"""A small local runner for the subset of GitHub Actions the pipeline lab uses. It is NOT GitHub Actions: a run here
is reported as a local run, never as a GitHub Actions run.

What it models, so that a pipeline that only works by accident fails here as it would on GitHub:
- jobs in `needs` order, each skipped when a job it needs did not succeed, or when its `if` is false;
- a fresh machine per job: its own workspace and artifacts folder, and the lab's images removed between jobs, so a
  job can only use an image it built or downloaded itself;
- step and job outputs through $GITHUB_OUTPUT, and `${{ }}` expressions over github, env, needs and steps;
- actions/checkout and actions/setup-python (no-ops: the workspace is a copy of the lab and Python is this one),
  and actions/upload-artifact / download-artifact (copied through a store for the run).

What it does not model: runners other than ubuntu-latest, matrices, reusable workflows, containers, `services`
(the lab's own local registry stands in for them), environments' protection rules and concurrency groups (those are
checked statically), and shells: each `run` line is one command, run without a shell, with $VARS expanded.
"""
from __future__ import annotations

import ast
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

import yaml

EXPR = re.compile(r'\$\{\{\s*(.*?)\s*\}\}')
SHELL_SYNTAX = re.compile(r'[|;&<>`]|\$\(')
SUPPORTED = {'actions/checkout', 'actions/setup-python', 'actions/upload-artifact', 'actions/download-artifact'}


class WorkflowError(Exception):
    pass


def load(path: Path) -> dict:
    data = yaml.safe_load(path.read_text(encoding='utf-8'))
    if not isinstance(data, dict):
        raise WorkflowError(f'{path.name} is not a YAML mapping')
    # YAML 1.1 reads the key `on` as the boolean True.
    if True in data and 'on' not in data:
        data['on'] = data.pop(True)
    return data


@dataclass
class JobResult:
    name: str
    status: str  # success, failure, skipped
    outputs: dict[str, str] = field(default_factory=dict)
    log: list[str] = field(default_factory=list)


@dataclass
class Run:
    jobs: dict[str, JobResult]

    def status(self, job: str) -> str:
        return self.jobs[job].status if job in self.jobs else 'absent'

    @property
    def succeeded(self) -> bool:
        return all(j.status != 'failure' for j in self.jobs.values())

    def log(self) -> str:
        return '\n'.join(f'[{j.name}: {j.status}]\n' + '\n'.join(j.log) for j in self.jobs.values())


def order(jobs: dict) -> list[str]:
    done: list[str] = []
    pending = dict(jobs)
    while pending:
        ready = [n for n, j in pending.items() if all(d in done for d in needs_of(j))]
        if not ready:
            raise WorkflowError(f'jobs with unknown or circular needs: {", ".join(pending)}')
        for n in sorted(ready):
            done.append(n)
            del pending[n]
    return done


def needs_of(job: dict) -> list[str]:
    needs = job.get('needs') or []
    return [needs] if isinstance(needs, str) else list(needs)


class Context:
    def __init__(self, github: dict, env: dict, needs: dict, steps: dict, job_status: str = 'success'):
        self.github, self.env, self.needs, self.steps, self.job_status = github, env, needs, steps, job_status

    def value(self, ref: str) -> str:
        parts = ref.split('.')
        try:
            if parts[0] == 'github':
                return str(self.github.get(parts[1], ''))
            if parts[0] == 'env':
                return str(self.env.get(parts[1], ''))
            if parts[0] == 'secrets' or parts[0] == 'vars':
                return ''
            if parts[0] == 'needs' and parts[2] == 'outputs':
                return self.needs[parts[1]].outputs.get(parts[3], '')
            if parts[0] == 'needs' and parts[2] == 'result':
                return self.needs[parts[1]].status
            if parts[0] == 'steps' and parts[2] == 'outputs':
                return self.steps.get(parts[1], {}).get(parts[3], '')
        except (IndexError, KeyError):
            pass
        raise WorkflowError(f'the local runner cannot evaluate ${{{{ {ref} }}}}')

    def substitute(self, text: str) -> str:
        return EXPR.sub(lambda m: self.value(m.group(1)), str(text))

    def condition(self, expression, default: str = 'success()') -> bool:
        expr = str(expression if expression is not None else default).strip()
        m = EXPR.fullmatch(expr)
        expr = m.group(1) if m else expr
        if not re.search(r'\b(success|failure|always|cancelled)\(\)', expr):
            expr = f'success() && ({expr})'

        def literal(match: re.Match) -> str:
            token = match.group(0)
            if token.startswith("'"):
                return repr(token[1:-1])
            return repr(self.value(token))

        py = re.sub(r"'[^']*'|\b(github|env|needs|steps)(\.[A-Za-z0-9_-]+)+", literal, expr)
        py = (py.replace('&&', ' and ').replace('||', ' or ').replace('success()', str(self.job_status == 'success'))
              .replace('failure()', str(self.job_status == 'failure')).replace('always()', 'True')
              .replace('cancelled()', 'False'))
        py = re.sub(r'!(?!=)', ' not ', py)
        try:
            tree = ast.parse(py.strip(), mode='eval')
        except SyntaxError:
            tree = None
        allowed = (ast.Expression, ast.BoolOp, ast.And, ast.Or, ast.UnaryOp, ast.Not, ast.Compare, ast.Eq, ast.NotEq,
                   ast.Constant)
        if tree is None or not all(isinstance(n, allowed) for n in ast.walk(tree)):
            raise WorkflowError(f'the local runner cannot evaluate the condition {expression!r}')
        return bool(eval(compile(tree, '<if>', 'eval'), {'__builtins__': {}}, {}))  # noqa: S307 (checked above)


def run_workflow(path: Path, source: Path, *, event: str = 'push', ref: str = 'refs/heads/main', sha: str = '',
                 extra_env: dict[str, str] | None = None, between_jobs=None, timeout: float = 900) -> Run:
    """Runs the workflow at ``path``; each job's workspace is a fresh copy of ``source`` (the archive root).
    ``between_jobs`` is called after every job (the lab removes its images there: a fresh machine per job)."""
    wf = load(path)
    jobs = wf.get('jobs') or {}
    if not isinstance(jobs, dict) or not jobs:
        raise WorkflowError('the workflow has no jobs')
    sha = sha or '0' * 40
    root = Path(tempfile.mkdtemp(prefix='sba-workflow-'))
    store = root / 'artifact-store'
    store.mkdir()
    results: dict[str, JobResult] = {}
    try:
        for name in order(jobs):
            job = jobs[name]
            result = JobResult(name, 'skipped')
            results[name] = result
            needed = {n: results[n] for n in needs_of(job)}
            upstream = 'success' if all(r.status == 'success' for r in needed.values()) else 'failure'
            workspace = root / name / 'workspace'
            github = {'event_name': event, 'ref': ref, 'sha': sha, 'workspace': str(workspace), 'job': name,
                      'repository': 'learner/orders'}
            env = {}
            ctx = Context(github, env, needed, {}, upstream)
            for k, v in (wf.get('env') or {}).items():
                env[k] = ctx.substitute(v)
            for k, v in (job.get('env') or {}).items():
                env[k] = ctx.substitute(v)
            if not ctx.condition(job.get('if')):
                result.log.append(f'skipped: if {job.get("if")!r}' if job.get('if') else 'skipped: a needed job failed')
                continue
            shutil.copytree(source, workspace, ignore=shutil.ignore_patterns('.artifacts', '__pycache__', '.pytest_cache'))
            env.update(extra_env or {})
            result.status = run_job(job, ctx, workspace, store, result, timeout)
            if result.status == 'success':
                for k, v in (job.get('outputs') or {}).items():
                    result.outputs[k] = ctx.substitute(v)
            if between_jobs:
                between_jobs(name)
        return Run(results)
    finally:
        shutil.rmtree(root, ignore_errors=True)


def run_job(job: dict, ctx: Context, workspace: Path, store: Path, result: JobResult, timeout: float) -> str:
    steps = job.get('steps') or []
    status = 'success'
    for i, step in enumerate(steps):
        sid = step.get('id') or f'step{i}'
        ctx.job_status = status
        if not ctx.condition(step.get('if')):
            continue
        env = dict(os.environ)
        env.update(ctx.env)
        for k, v in (step.get('env') or {}).items():
            env[k] = ctx.substitute(v)
        output_file = workspace.parent / f'output-{i}'
        output_file.write_text('', encoding='utf-8')
        env.update({'GITHUB_OUTPUT': str(output_file), 'GITHUB_JOB': ctx.github['job'], 'GITHUB_SHA': ctx.github['sha'],
                    'GITHUB_REF': ctx.github['ref'], 'GITHUB_EVENT_NAME': ctx.github['event_name'],
                    'GITHUB_WORKSPACE': str(workspace), 'CI': 'true'})
        try:
            if 'uses' in step:
                ok = use(step, ctx, workspace, store, result)
            elif 'run' in step:
                ok = run_step(ctx.substitute(step['run']), env, workspace, result, timeout)
            else:
                raise WorkflowError(f'step {sid} has neither uses nor run')
        except WorkflowError as e:
            result.log.append(f'error: {e}')
            ok = False
        outputs = {}
        for line in output_file.read_text(encoding='utf-8').splitlines():
            if '=' in line:
                k, v = line.split('=', 1)
                outputs[k.strip()] = v.strip()
        ctx.steps[sid] = outputs
        if not ok:
            status = 'failure'
            if not step.get('continue-on-error'):
                ctx.job_status = 'failure'
    return status


def use(step: dict, ctx: Context, workspace: Path, store: Path, result: JobResult) -> bool:
    action, _, version = str(step['uses']).partition('@')
    if action not in SUPPORTED:
        raise WorkflowError(f'the local runner does not support {action}')
    result.log.append(f'uses {action}@{version}')
    params = {k: ctx.substitute(v) for k, v in (step.get('with') or {}).items()}
    if action == 'actions/upload-artifact':
        name, src = params.get('name', 'artifact'), workspace / params['path']
        if not src.exists():
            result.log.append(f'upload-artifact: {params["path"]} does not exist')
            return False
        dest = store / name
        dest.mkdir(parents=True, exist_ok=True)
        if src.is_file():
            shutil.copy2(src, dest / src.name)
        else:
            shutil.copytree(src, dest, dirs_exist_ok=True)
    elif action == 'actions/download-artifact':
        name = params.get('name', 'artifact')
        if not (store / name).exists():
            result.log.append(f'download-artifact: no artifact named {name} in this run')
            return False
        shutil.copytree(store / name, workspace / params.get('path', '.'), dirs_exist_ok=True)
    return True


def run_step(script: str, env: dict, workspace: Path, result: JobResult, timeout: float) -> bool:
    for line in [l.strip() for l in script.splitlines() if l.strip() and not l.strip().startswith('#')]:
        if SHELL_SYNTAX.search(line):
            raise WorkflowError(f'the local runner runs one plain command per line, without a shell: {line!r}')
        expanded = re.sub(r'\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?', lambda m: env.get(m.group(1), ''), line)
        argv = shlex.split(expanded)
        if argv and argv[0] in ('python', 'python3'):
            argv[0] = sys.executable
        result.log.append(f'$ {line}')
        r = subprocess.run(argv, cwd=workspace, env=env, capture_output=True, text=True, encoding='utf-8',
                           errors='replace', timeout=timeout)
        result.log.append((r.stdout + r.stderr).strip()[-3000:])
        if r.returncode != 0:
            result.log.append(f'exit {r.returncode}')
            return False
    return True
