"""Docker and Compose helpers. Every project, image and volume the labs create is named sba-…, and only those are
ever removed. Nothing here prunes, and nothing touches containers the lab did not start."""
from __future__ import annotations

import json
import re
from pathlib import Path

from . import sh

PROJECT = re.compile(r'^sba-[a-z0-9-]{1,40}$')
# A lab image, or its copy tagged for the lab's own local registry (127.0.0.1:<port>/sba-lab/…).
IMAGE = re.compile(r'^((127\.0\.0\.1|localhost):\d+/)?sba-lab/[a-z0-9._/-]+:[A-Za-z0-9._-]+$')
CONTAINER = re.compile(r'^sba-[a-z0-9-]{1,40}$')


def docker(*args: str, check: bool = True, timeout: float = 600, stdin: str | None = None) -> sh.Result:
    return sh.run([sh.tool('docker'), *args], check=check, timeout=timeout, stdin=stdin)


class Compose:
    """One Compose project with an explicit, lab-owned name."""

    def __init__(self, project: str, *files: Path | str, env_file: Path | None = None):
        if not PROJECT.match(project):
            raise ValueError(f'Compose project names in the labs start with sba-: {project!r}')
        self.project = project
        self.files = [str(f) for f in files]
        self.env_file = env_file

    def _base(self) -> list[str]:
        args = ['compose', '-p', self.project]
        for f in self.files:
            args += ['-f', f]
        if self.env_file is not None:
            args += ['--env-file', str(self.env_file)]
        return args

    def __call__(self, *args: str, check: bool = True, timeout: float = 900) -> sh.Result:
        return docker(*self._base(), *args, check=check, timeout=timeout)

    def up(self, *services: str, build: bool = False, wait: bool = True, timeout: float = 900) -> sh.Result:
        args = ['up', '-d']
        if build:
            args.append('--build')
        if wait:
            args += ['--wait', '--wait-timeout', str(int(timeout))]
        return self(*args, *services, check=False, timeout=timeout + 60)

    def down(self, *, volumes: bool = False) -> sh.Result:
        """Removes this project's containers and networks; with volumes=True also its own named volumes."""
        args = ['down', '--remove-orphans', '--timeout', '20']
        if volumes:
            args.append('--volumes')
        result = self(*args, check=False, timeout=300)
        if volumes:
            # Anonymous volumes of containers removed earlier (for example a database without a named volume)
            # are left behind by `down`. Remove those that carry this project's label, and only those.
            left = docker('volume', 'ls', '-q', '--filter', f'label=com.docker.compose.project={self.project}',
                          check=False).out.split()
            for name in left:
                docker('volume', 'rm', name, check=False, timeout=60)
        return result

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
