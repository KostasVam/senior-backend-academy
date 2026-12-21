"""Docker and Compose helpers. Every project, image and volume the labs create is named sba-…, and only those are
ever removed. Nothing here prunes, and nothing touches containers the lab did not start."""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

from . import sh

PROJECT = re.compile(r'^sba-[a-z0-9-]{1,40}$')
# A lab image, or its copy tagged for the lab's own local registry (127.0.0.1:<port>/sba-lab/…).
IMAGE = re.compile(r'^((127\.0\.0\.1|localhost):\d+/)?sba-lab/[a-z0-9._/-]+:[A-Za-z0-9._-]+$')
CONTAINER = re.compile(r'^sba-[a-z0-9-]{1,40}$')


def docker(*args: str, check: bool = True, timeout: float = 600, stdin: str | None = None) -> sh.Result:
    return sh.run([sh.tool('docker'), *args], check=check, timeout=timeout, stdin=stdin)


# Part 9B (P9B.11 A): a registry that rate-limits the download is an environment failure, not a lab result.
# Maven already retries a 429 itself (three times, five seconds apart, by default); in CI that was not enough
# for Maven Central's limit, and the lab failed before any check. Only these messages are retried; a failure
# of the build itself (a compile error, a missing file, a test) is returned at once.
RATE_LIMITED = re.compile(r'status code: 429|Too Many Requests|toomanyrequests', re.IGNORECASE)
BUILD_RETRY_WAITS_S = (60, 180)
# Only the end of the output, where the error that stopped the build is: a 429 that Maven got past earlier
# in the same build must not make a later compile error look like a rate limit.
RATE_LIMIT_TAIL_LINES = 60


def rate_limited(text: str) -> bool:
    """True when the error at the end of a failed build's output is a registry rate limit."""
    return bool(RATE_LIMITED.search('\n'.join(text.splitlines()[-RATE_LIMIT_TAIL_LINES:])))


def build(*args: str, timeout: float = 1800, waits: tuple[float, ...] = BUILD_RETRY_WAITS_S,
          sleep=None) -> sh.Result:
    """``docker build`` with at most ``len(waits)`` more attempts when, and only when, the end of the output says a
    registry rate-limited a download. Each retry is also raised as a warning, so pytest's summary (``-ra``) lists
    it even when the test passes and its output is not shown."""
    import time
    import warnings
    pause = sleep or time.sleep
    result = docker('build', *args, check=False, timeout=timeout)
    for wait in waits:
        if result.ok or not rate_limited(result.text):
            return result
        message = f'docker build: a registry rate-limited a download; retrying in {wait:g} s'
        print(message, flush=True)
        warnings.warn(message, RuntimeWarning, stacklevel=2)
        pause(wait)
        result = docker('build', *args, check=False, timeout=timeout)
    return result


PROJECT_LABEL = 'com.docker.compose.project'
WORKING_DIR_LABEL = 'com.docker.compose.project.working_dir'
# Compose commands that only read; every other one first checks that the project is this lab's.
READ_ONLY = {'ps', 'logs', 'config', 'ls', 'version', 'images', 'top', 'port'}


class ForeignProject(RuntimeError):
    """A Compose project with the lab's name exists, but was not started from this lab's directory."""


class CleanupError(RuntimeError):
    """Cleanup could not finish; nothing beyond what the message lists was removed."""


class Compose:
    """One Compose project with an explicit, lab-owned name.

    Ownership is checked, not assumed from the name: before any command that changes the project, every container
    carrying its project label must have been started from a directory inside this lab
    (``com.docker.compose.project.working_dir``). A project of the same name started anywhere else is refused.

    Volumes are removed only when they were mounted by one of this lab's own containers: before each changing
    command the lab records those mounts in a ledger under the lab's state directory, and ``down(volumes=True)``
    removes exactly the recorded volumes. A volume that merely carries the project label is reported, not removed.
    ``docker compose down --volumes`` is never used, because it would remove every volume with the project label.
    """

    def __init__(self, project: str, *files: Path | str, env_file: Path | None = None):
        if not PROJECT.match(project):
            raise ValueError(f'Compose project names in the labs start with sba-: {project!r}')
        self.project = project
        self.files = [str(f) for f in files]
        self.env_file = env_file
        self.left_behind: list[str] = []

    def _base(self) -> list[str]:
        args = ['compose', '-p', self.project]
        for f in self.files:
            args += ['-f', f]
        if self.env_file is not None:
            args += ['--env-file', str(self.env_file)]
        return args

    def __call__(self, *args: str, check: bool = True, timeout: float = 900) -> sh.Result:
        if args and args[0] not in READ_ONLY:
            self._record(self._own_containers())
        return docker(*self._base(), *args, check=check, timeout=timeout)

    # --- ownership ---------------------------------------------------------------------------------------------

    def _own_containers(self) -> list[dict]:
        """The project's containers, after checking that each one belongs to this lab; raises ForeignProject."""
        r = docker('ps', '--all', '--quiet', '--no-trunc', '--filter', f'label={PROJECT_LABEL}={self.project}',
                   check=False, timeout=60)
        if not r.ok:
            raise CleanupError(f'could not list the containers of Compose project {self.project}: {r.text[-500:]}')
        ids = r.out.split()
        if not ids:
            return []
        r = docker('container', 'inspect', *ids, check=False, timeout=60)
        if not r.ok:
            raise CleanupError(f'could not inspect the containers of Compose project {self.project}: {r.text[-500:]}')
        containers = json.loads(r.out)
        foreign = []
        for c in containers:
            labels = (c.get('Config') or {}).get('Labels') or {}
            if labels.get(PROJECT_LABEL) != self.project or not _inside_lab(labels.get(WORKING_DIR_LABEL, '')):
                foreign.append(f"{c.get('Name', c.get('Id', '?')).lstrip('/')} "
                               f"(started from {labels.get(WORKING_DIR_LABEL) or 'an unknown directory'})")
        if foreign:
            raise ForeignProject(
                f'A Compose project named {self.project} exists that was not started from this lab ({sh.ROOT}): '
                f'{", ".join(foreign)}. The lab will not change or remove it. If it is an old copy of this lab, '
                f'run "docker compose -p {self.project} down" in its own directory; otherwise rename that project.')
        return containers

    def _ledger(self) -> Path:
        return sh.state_dir() / 'compose' / f'{self.project}.volumes.json'

    def _recorded(self) -> list[str]:
        path = self._ledger()
        return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else []

    def _save(self, names: list[str]) -> None:
        path = self._ledger()
        if names:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(sorted(set(names))), encoding='utf-8')
        elif path.is_file():
            path.unlink()

    def _record(self, containers: list[dict]) -> None:
        """Adds the volumes mounted by this lab's own containers to the ledger."""
        mounted = [m['Name'] for c in containers for m in (c.get('Mounts') or [])
                   if m.get('Type') == 'volume' and m.get('Name')]
        if mounted:
            self._save(self._recorded() + mounted)

    # --- lifecycle ---------------------------------------------------------------------------------------------

    def up(self, *services: str, build: bool = False, wait: bool = True, timeout: float = 900) -> sh.Result:
        args = ['up', '-d']
        if build:
            args.append('--build')
        if wait:
            args += ['--wait', '--wait-timeout', str(int(timeout))]
        return self(*args, *services, check=False, timeout=timeout + 60)

    def down(self, *, volumes: bool = False) -> sh.Result:
        """Removes this project's containers and networks; with volumes=True also the volumes they recorded.

        Raises ForeignProject if the project is not this lab's (nothing is removed), and CleanupError if Compose,
        volume discovery or a removal fails (the ledger keeps what was not removed, so a second run can finish).
        After a successful run, ``left_behind`` lists volumes with the project label that were not recorded as
        this lab's and were therefore left alone.
        """
        result = self('down', '--remove-orphans', '--timeout', '20', check=False, timeout=300)
        if not result.ok:
            raise CleanupError(f'docker compose down failed for {self.project}; no volume was removed: '
                               f'{result.text[-1000:]}')
        if volumes:
            self._remove_recorded_volumes()
        return result

    def _remove_recorded_volumes(self) -> None:
        failed: list[str] = []
        kept: list[str] = []
        for name in self._recorded():
            r = docker('volume', 'inspect', '--format', '{{json .Labels}}', name, check=False, timeout=60)
            if not r.ok:
                if 'no such volume' in r.text.lower():
                    continue                                   # already gone
                failed.append(f'{name} (inspect: {r.text[-200:]})')
                kept.append(name)
                continue
            labels = json.loads(r.out.strip() or 'null') or {}
            owner = labels.get(PROJECT_LABEL)
            if owner is not None and owner != self.project:
                self.left_behind.append(f'{name} (now labelled for project {owner})')
                continue                                       # not ours any more; forget it, never remove it
            rm = docker('volume', 'rm', name, check=False, timeout=60)
            if not rm.ok:
                failed.append(f'{name} ({rm.text[-200:]})')
                kept.append(name)
        self._save(kept)
        r = docker('volume', 'ls', '--quiet', '--filter', f'label={PROJECT_LABEL}={self.project}', check=False,
                   timeout=60)
        if not r.ok:
            failed.append(f'listing the volumes labelled {self.project} ({r.text[-200:]})')
        else:
            self.left_behind += [f'{v} (labelled {self.project} but not recorded by this lab)'
                                 for v in r.out.split() if v not in kept]
        if failed:
            raise CleanupError(f'cleanup of {self.project} did not finish: ' + '; '.join(failed))

    def ps(self) -> list[dict]:
        r = self('ps', '--all', '--format', 'json', check=False)
        out = []
        for line in r.out.splitlines():
            line = line.strip()
            if not line:
                continue
            data = json.loads(line)
            out.extend(data if isinstance(data, list) else [data])
        return out

    def logs(self, service: str, tail: int = 200) -> str:
        return self('logs', '--no-color', '--tail', str(tail), service, check=False).text

    def exec(self, service: str, *command: str, check: bool = False, timeout: float = 120) -> sh.Result:
        return self('exec', '-T', service, *command, check=check, timeout=timeout)


def _inside_lab(directory: str) -> bool:
    """Whether a Compose working directory lies inside this lab (case-insensitive where the platform is)."""
    # Only an absolute path of this platform counts: os.path.abspath would place a relative path, or another
    # platform's path such as D:\\work on Linux, inside the current directory.
    if not directory or not os.path.isabs(directory):
        return False
    root = os.path.normcase(os.path.abspath(sh.ROOT))
    path = os.path.normcase(os.path.abspath(directory))
    try:
        return os.path.commonpath([root, path]) == root
    except ValueError:                                         # different drives
        return False


def remove_image(tag: str) -> None:
    """Removes one lab image by exact tag."""
    if not IMAGE.match(tag):
        raise ValueError(f'refusing to remove {tag!r}: lab images are tagged sba-lab/…')
    docker('image', 'rm', '--force', tag, check=False, timeout=120)


def lab_images(repository: str) -> list[str]:
    """The local tags of one lab repository (sba-lab/<name>), including copies tagged for a local registry."""
    if not re.fullmatch(r'sba-lab/[a-z0-9._-]+', repository):
        raise ValueError(f'not a lab repository: {repository!r}')
    r = docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}', check=False)
    return sorted({t for t in r.out.split() if IMAGE.match(t) and t.split(':')[-2].endswith(repository)})


def remove_container(name: str) -> None:
    """Removes one lab container by exact name, with its anonymous volumes."""
    if not CONTAINER.match(name):
        raise ValueError(f'refusing to remove container {name!r}: lab containers are named sba-…')
    docker('rm', '--force', '--volumes', name, check=False, timeout=120)


def image_size(tag: str) -> int:
    return int(docker('image', 'inspect', tag, '--format', '{{.Size}}').out.strip())


def image_store() -> str:
    """The image store this Docker uses: ``containerd`` (the containerd image store) or the classic storage driver's
    name, such as ``overlay2``. ``docker image inspect``'s
    ``.Size`` is not comparable between the two: on the runners measured, the containerd store's figure was well
    under half the overlay2 store's for the same image (docs/INFRASTRUCTURE_LAB_VERIFICATION.md)."""
    status = docker('info', '--format', '{{json .DriverStatus}}', check=False).out
    if 'io.containerd.snapshotter' in status:
        return 'containerd'
    return docker('info', '--format', '{{.Driver}}', check=False).out.strip() or 'unknown'
