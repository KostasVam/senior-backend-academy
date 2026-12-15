"""Running commands, with a log of what ran and a replaceable runner for tests."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Sequence

ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Result:
    code: int
    out: str
    err: str

    @property
    def ok(self) -> bool:
        return self.code == 0

    @property
    def text(self) -> str:
        return (self.out + self.err).strip()


class CommandError(RuntimeError):
    def __init__(self, args: Sequence[str], result: Result):
        super().__init__(f'command failed ({result.code}): {" ".join(args)}\n{result.text[-3000:]}')
        self.result = result


Runner = Callable[[Sequence[str], 'str | None', float, 'dict[str, str] | None'], Result]


def _subprocess_runner(args: Sequence[str], stdin: str | None, timeout: float, env: dict[str, str] | None) -> Result:
    try:
        p = subprocess.run(list(args), input=stdin, capture_output=True, text=True, encoding='utf-8',
                           errors='replace', timeout=timeout, env=env)
    except subprocess.TimeoutExpired as e:
        out = e.stdout if isinstance(e.stdout, str) else (e.stdout or b'').decode(errors='replace')
        return Result(124, out, f'timed out after {timeout:.0f} s')
    return Result(p.returncode, p.stdout or '', p.stderr or '')


_runner: Runner = _subprocess_runner
LOG: list[str] = []


def set_runner(runner: Runner | None) -> None:
    """Replaces how commands run (tests use a fake). None restores real subprocesses."""
    global _runner
    _runner = runner or _subprocess_runner


def run(args: Sequence[str], *, check: bool = True, stdin: str | None = None, timeout: float = 300,
        env: dict[str, str] | None = None) -> Result:
    LOG.append(' '.join(args))
    if os.environ.get('SBA_LAB_ECHO'):
        print('$', ' '.join(args), file=sys.stderr)
    result = _runner(args, stdin, timeout, env)
    if check and not result.ok:
        raise CommandError(args, result)
    return result


def tools_dir() -> Path | None:
    """The pinned tools: $SBA_LAB_TOOLS, else the nearest .tools/bin above this archive."""
    env = os.environ.get('SBA_LAB_TOOLS')
    if env:
        return Path(env)
    for parent in [ROOT, *ROOT.parents]:
        candidate = parent / '.tools' / 'bin'
        if candidate.is_dir():
            return candidate
    return None


def tool(name: str) -> str:
    """The path of a tool: the pinned copy when present, otherwise the one on PATH."""
    d = tools_dir()
    if d is not None:
        for candidate in (d / f'{name}.exe', d / name):
            if candidate.is_file():
                return str(candidate)
    found = shutil.which(name)
    if not found:
        raise FileNotFoundError(f'{name} was not found. Run "python tools.py install" or see README.md, Setup.')
    return found


def state_dir() -> Path:
    """Where the lab keeps its kubeconfig and scratch files. Never inside the user's home configuration."""
    d = tools_dir()
    base = d.parent if d is not None else ROOT / '.tools'
    path = base / 'state'
    path.mkdir(parents=True, exist_ok=True)
    return path
