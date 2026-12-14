"""Lab 5 checks: the pipeline's policy (read statically and by actionlint), its behaviour (run job by job on the local
runner against a local registry), the review, and the Helm chart (linted, rendered, installed, tested, rolled back).

The local runner is not GitHub Actions; nothing here claims a GitHub Actions run (see the README).
"""
from __future__ import annotations

import json
import re
import shutil
import tempfile
import urllib.request
from pathlib import Path

import pytest
import yaml

from labkit import cluster, docker, k8s, sh, workflow

LAB = Path(__file__).resolve().parent
PIPELINE = LAB / 'pipeline.yml'
REPOSITORY = 'sba-lab/cicd-orders'
REGISTRY_NAME = 'sba-cicd-registry'
REGISTRY_IMAGE = 'registry:3@sha256:478f5cb50b0be69cec368703677c25cfc92f69b47dc35ad0d79f797f461f00d2'
MANIFEST_TYPES = 'application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, ' \
                 'application/vnd.docker.distribution.manifest.v2+json'
SHA_MAIN, SHA_PR, SHA_BROKEN = 'a1' * 20, 'b2' * 20, 'c3' * 20


def pipeline() -> dict:
    return workflow.load(PIPELINE)


def runs(job: dict) -> str:
    return '\n'.join(str(s.get('run', '')) for s in job.get('steps') or [])


def jobs_running(wf: dict, command: str) -> list[str]:
    return [n for n, j in wf['jobs'].items() if re.search(rf'ci\.py\s+{command}\b', runs(j))]


def ancestors(wf: dict, name: str) -> set[str]:
    seen: set[str] = set()
    todo = workflow.needs_of(wf['jobs'][name])
    while todo:
        n = todo.pop()
        if n not in seen and n in wf['jobs']:
            seen.add(n)
            todo += workflow.needs_of(wf['jobs'][n])
    return seen


# --- Policy -------------------------------------------------------------------------------------------------------

def test_actionlint_accepts_the_pipeline():
    r = sh.run([sh.tool('actionlint'), '-shellcheck=', '-pyflakes=', '-no-color', str(PIPELINE)], check=False)
    assert r.ok, r.text


def test_token_permissions_are_read_only():
    wf = pipeline()
    assert isinstance(wf.get('permissions'), dict), 'set the top-level permissions explicitly (the default may be write)'
    blocks = [('workflow', wf['permissions'])] + [(n, j['permissions']) for n, j in wf['jobs'].items()
                                                 if 'permissions' in j]
    for owner, perms in blocks:
        assert isinstance(perms, dict), f'{owner}: permissions must list scopes, not {perms!r}'
        writes = {k: v for k, v in perms.items() if v == 'write'}
        assert not writes, f'{owner} grants write access it does not need: {writes}'


def test_every_action_is_pinned_to_a_commit():
    for name, job in pipeline()['jobs'].items():
        for step in job.get('steps') or []:
            if 'uses' in step:
                assert re.fullmatch(r'[\w.-]+/[\w./-]+@[0-9a-f]{40}', step['uses']), \
                    f'{name}: {step["uses"]} is not pinned to a full commit SHA (a tag can be moved)'


def test_no_privileged_trigger():
    triggers = pipeline()['on']
    names = [triggers] if isinstance(triggers, str) else list(triggers)
    assert 'pull_request_target' not in names and 'workflow_run' not in names, \
        'these triggers run with the base repository\'s secrets and token; this pipeline needs neither'


def test_no_secret_reaches_a_script():
    for name, job in pipeline()['jobs'].items():
        assert 'secrets.' not in runs(job), f'{name}: a secret is interpolated into a run script'


def test_every_job_has_a_timeout():
    for name, job in pipeline()['jobs'].items():
        assert isinstance(job.get('timeout-minutes'), int) and job['timeout-minutes'] <= 30, \
            f'{name}: set timeout-minutes (the default is 360)'


def test_publication_depends_on_the_tests():
    wf = pipeline()
    testers, publishers = jobs_running(wf, 'test'), jobs_running(wf, 'publish')
    assert testers and publishers, 'the pipeline must test and publish the image'
    def step_index(job: str, command: str) -> int:
        return next(i for i, s in enumerate(wf['jobs'][job].get('steps') or [])
                    if re.search(rf'ci\.py\s+{command}\b', str(s.get('run', ''))))

    for p in publishers:
        gated = any(t in ancestors(wf, p) or (t == p and step_index(p, 'test') < step_index(p, 'publish'))
                    for t in testers)
        assert gated, f'{p} can publish before, or without, the tests having passed'


def test_deployments_are_serialised():
    wf = pipeline()
    deployers = [n for n, j in wf['jobs'].items() if j.get('environment')]
    assert deployers, 'the deployment job must name its environment (protection rules attach to it)'
    for n in deployers:
        conc = wf['jobs'][n].get('concurrency') or wf.get('concurrency')
        assert isinstance(conc, dict) and conc.get('group'), f'{n}: two runs could deploy at once (no concurrency group)'
        assert conc.get('cancel-in-progress') in (False, None), f'{n}: a newer run would cancel a deployment midway'


# --- Behaviour -------------------------------------------------------------------------------------------------

@pytest.fixture(scope='module')
def registry():
    docker.remove_container(REGISTRY_NAME)
    docker.docker('run', '-d', '--name', REGISTRY_NAME, '--label', f'{k8s.LABEL}=cicd', '-p', '127.0.0.1::5000',
                  REGISTRY_IMAGE, timeout=300)
    port = docker.docker('port', REGISTRY_NAME, '5000').out.split()[0].rsplit(':', 1)[1]
    address = f'127.0.0.1:{port}'
    k8s.wait_for(lambda: _http_ok(f'http://{address}/v2/'), 30, 1, 'the local registry')
    try:
        yield address
    finally:
        docker.remove_container(REGISTRY_NAME)
        _remove_lab_images()


def _http_ok(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=3) as r:
            return r.status == 200
    except OSError:
        return False


def _remove_lab_images(_job: str = '') -> None:
    # A fresh machine per job: the next job only has the images it builds or downloads itself.
    for tag in docker.lab_images(REPOSITORY):
        docker.remove_image(tag)


def _digest(address: str, reference: str) -> str | None:
    req = urllib.request.Request(f'http://{address}/v2/{REPOSITORY}/manifests/{reference}', method='HEAD',
                                 headers={'Accept': MANIFEST_TYPES})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.headers['Docker-Content-Digest']
    except OSError:
        return None


def _run(registry: str, *, event: str, ref: str, sha: str, break_tests: bool = False):
    src = Path(tempfile.mkdtemp(prefix='sba-cicd-src-'))
    try:
        shutil.copytree(LAB, src / 'labs' / LAB.name, ignore=shutil.ignore_patterns('.artifacts', '__pycache__'))
        if break_tests:
            orders = src / 'labs' / LAB.name / 'service' / 'orders.py'
            orders.write_text(orders.read_text(encoding='utf-8').replace(
                "return sum(o['quantity'] for o in orders)", "return sum(o['quantity'] for o in orders) + 1"),
                encoding='utf-8')
        ledger = src / 'ledger.jsonl'
        ledger.write_text('', encoding='utf-8')
        run = workflow.run_workflow(PIPELINE, src, event=event, ref=ref, sha=sha, between_jobs=_remove_lab_images,
                                    extra_env={'LAB_REGISTRY': registry, 'LAB_LEDGER': str(ledger)})
        entries = [json.loads(line) for line in ledger.read_text(encoding='utf-8').splitlines() if line.strip()]
        return run, entries
    finally:
        shutil.rmtree(src, ignore_errors=True)


@pytest.fixture(scope='module')
def main_run(registry):
    return _run(registry, event='push', ref='refs/heads/main', sha=SHA_MAIN)


def steps(entries: list[dict], step: str) -> list[dict]:
    return [e for e in entries if e['step'] == step]


def test_main_pipeline_succeeds(main_run):
    run, entries = main_run
    assert run.succeeded, run.log()
    for step in ('build', 'test', 'publish', 'promote', 'render'):
        assert steps(entries, step), f'no {step} step ran on a push to main\n{run.log()}'


def test_the_image_is_built_once(main_run):
    run, entries = main_run
    builds = steps(entries, 'build')
    assert len(builds) == 1, f'the image was built {len(builds)} times, in jobs {[b["job"] for b in builds]}: build ' \
                             'once and pass the image on, or what is tested is not what is published'


def test_the_tests_ran_on_the_built_image(main_run):
    _, entries = main_run
    built = steps(entries, 'build')[0]['image_id']
    for t in steps(entries, 'test'):
        assert t['image_id'] == built, f'job {t["job"]} tested {t["image_id"]}, not the built image {built}'


def test_the_published_image_is_the_tested_image(main_run):
    _, entries = main_run
    built = steps(entries, 'build')[0]['image_id']
    for p in steps(entries, 'publish'):
        assert p['image_id'] == built, f'job {p["job"]} published {p["image_id"]}, not the tested image {built}'


def test_staging_points_at_the_published_digest(main_run, registry):
    _, entries = main_run
    published = steps(entries, 'publish')[0]['digest']
    promotions = steps(entries, 'promote')
    assert promotions and all(p['digest'] == published for p in promotions), (published, promotions)
    assert _digest(registry, 'staging') == published, 'the registry\'s staging tag does not name the published image'
    renders = steps(entries, 'render')
    assert renders and all(r['digest'] == published for r in renders), 'the deployment must pin the published digest'


def test_pull_requests_build_and_test_but_publish_nothing(registry):
    run, entries = _run(registry, event='pull_request', ref='refs/pull/7/merge', sha=SHA_PR)
    assert run.succeeded, run.log()
    assert steps(entries, 'test'), 'a pull request must still be built and tested'
    assert not steps(entries, 'publish') and not steps(entries, 'promote'), \
        f'a pull request published or promoted an image\n{run.log()}'
    assert _digest(registry, SHA_PR) is None


def test_a_failing_test_stops_publication(registry):
    run, entries = _run(registry, event='push', ref='refs/heads/main', sha=SHA_BROKEN, break_tests=True)
    assert not run.succeeded, 'a unit test was broken on purpose; the run must fail'
    assert not steps(entries, 'publish') and not steps(entries, 'promote'), \
        f'an image whose tests failed was published\n{run.log()}'
    assert _digest(registry, SHA_BROKEN) is None, 'the broken image reached the registry'


# --- Review --------------------------------------------------------------------------------------------------------

# Each issue in review/inherited-workflow.yml, and the lines a finding for it may point at.
EXPECTED = {
    'untrusted-code-with-privileges': {5, 15, 16, 17},
    'excessive-permissions': {9},
    'script-injection': {19},
    'tests-do-not-gate': {21, 22},
    'secret-on-command-line': {29, 30},
    'mutable-tag': {33, 34, 46},
    'rebuilt-for-production': {42, 43},
    'unpinned-third-party-action': {44},
    'no-deploy-concurrency': {36, 37, 38, 39},
}
OPTIONAL = {'action-pinned-by-tag': {15, 28, 41}}


def test_the_review_finds_every_problem():
    data = yaml.safe_load((LAB / 'review.yaml').read_text(encoding='utf-8')) or {}
    findings = data.get('findings') or []
    found: dict[str, list[int]] = {}
    for f in findings:
        issue, line, fix = f.get('issue'), f.get('line'), str(f.get('fix') or '')
        assert issue in EXPECTED or issue in OPTIONAL, f'unknown issue id {issue!r} (the README lists them)'
        lines = {**EXPECTED, **OPTIONAL}[issue]
        assert line in lines, f'{issue}: line {line} is not where that problem is'
        assert len(fix.split()) >= 6, f'{issue}: say what you would change (at least six words)'
        found.setdefault(issue, []).append(line)
    missing = sorted(set(EXPECTED) - set(found))
    assert not missing, f'problems the review missed: {missing}'


# --- Helm ----------------------------------------------------------------------------------------------------------

CHART = LAB / 'chart'
DIGEST = 'sha256:' + '0123456789abcdef' * 4


def helm(*args: str, check: bool = False, timeout: float = 300) -> sh.Result:
    return sh.run([sh.tool('helm'), *args], check=check, timeout=timeout)


CURL = 'curlimages/curl:8.17.0@sha256:935d9100e9ba842cdb060de42472c7ca90cfe9a7c96e4dacb55e79e560b3ff40'


def routed(ns: str) -> None:
    """A ready Pod is reached through its Service only once kube-proxy has programmed the endpoint; until then the
    Service refuses connections. Wait for that before `helm test`, so the test checks the release, not the timing."""
    k8s.wait_for(lambda: k8s.probe_pod(ns, ['curl', '-fsS', '--max-time', '5', 'http://orders/health'],
                                       image=CURL, name='sba-route-probe').code == 0,
                 60, 3, 'the orders Service routing to a ready Pod')


def rendered(*sets: str) -> list[dict]:
    r = helm('template', 'orders', str(CHART), *[a for s in sets for a in ('--set', s)])
    assert r.ok, r.text
    return [d for d in yaml.safe_load_all(r.out) if d]


def test_the_chart_lints():
    r = helm('lint', str(CHART), '--strict', '--set', f'image.digest={DIGEST}')
    assert r.ok, r.text


def test_the_chart_deploys_by_digest_and_refuses_no_image():
    docs = rendered(f'image.digest={DIGEST}')
    deployment = next(d for d in docs if d['kind'] == 'Deployment')
    container = deployment['spec']['template']['spec']['containers'][0]
    assert container['image'] == f'{REPOSITORY}@{DIGEST}'
    r = helm('template', 'orders', str(CHART))
    assert not r.ok, 'rendering without an image must fail, not deploy a default or latest'


def test_the_chart_renders_a_sound_deployment():
    docs = rendered(f'image.digest={DIGEST}')
    deployment = next(d for d in docs if d['kind'] == 'Deployment')
    service = next(d for d in docs if d['kind'] == 'Service')
    pod = deployment['spec']['template']
    container = pod['spec']['containers'][0]
    assert deployment['spec']['selector']['matchLabels'].items() <= pod['metadata']['labels'].items()
    assert service['spec']['selector'].items() <= pod['metadata']['labels'].items(), 'the Service selects no Pod'
    assert container.get('readinessProbe'), 'without readiness, traffic reaches Pods that are not ready'
    assert container.get('resources', {}).get('requests', {}).get('cpu'), 'set CPU and memory requests'
    assert container.get('resources', {}).get('limits', {}).get('memory'), 'set a memory limit'
    assert (pod['spec'].get('securityContext') or {}).get('runAsNonRoot') is True
    assert any(d['kind'] == 'Pod' and 'test' in str(d['metadata'].get('annotations', {}).get('helm.sh/hook'))
               for d in docs), 'the chart needs a helm test that calls the Service'


@pytest.fixture(scope='module')
def release():
    cluster.up()
    tag = f'{REPOSITORY}:helm'
    r = docker.docker('build', '-t', tag, str(LAB / 'service'), check=False, timeout=900)
    assert r.ok, r.text[-3000:]
    cluster.load_image(tag)
    kube = ['--kubeconfig', str(cluster.guard()), '--kube-context', cluster.CONTEXT]
    with k8s.namespace('cicd') as ns:
        yield ns, kube
        helm('uninstall', 'orders', '-n', ns, *kube, '--wait', timeout=180)
    docker.remove_image(tag)


def test_the_release_installs_passes_its_test_and_rolls_back(release):
    ns, kube = release
    r = helm('install', 'orders', str(CHART), '-n', ns, *kube, '--set', 'image.tag=helm', '--wait', '--timeout',
             '180s', timeout=240)
    assert r.ok, r.text
    routed(ns)
    t = helm('test', 'orders', '-n', ns, *kube, '--logs', '--timeout', '120s', timeout=180)
    assert t.ok, f'helm test failed after install:\n{t.text}'
    # A bad release: an image that does not exist. It must not become ready, and rollback must restore revision 1.
    bad = helm('upgrade', 'orders', str(CHART), '-n', ns, *kube, '--set', 'image.tag=does-not-exist', '--wait',
               '--timeout', '45s', timeout=120)
    assert not bad.ok, 'an upgrade to a missing image reported success'
    back = helm('rollback', 'orders', '1', '-n', ns, *kube, '--wait', '--timeout', '120s', timeout=180)
    assert back.ok, back.text
    routed(ns)
    t = helm('test', 'orders', '-n', ns, *kube, '--logs', '--timeout', '120s', timeout=180)
    assert t.ok, f'helm test failed after the rollback:\n{t.text}'
    image = k8s.get('deployment', ns, 'orders')['spec']['template']['spec']['containers'][0]['image']
    assert image.endswith(':helm'), f'after the rollback the Deployment runs {image}'
