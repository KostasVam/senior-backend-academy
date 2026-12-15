#!/usr/bin/env python3
"""The lab's command line. Works the same on Windows and Linux; needs Python 3.11+ and Docker.

    python lab.py tools                  install the pinned tools into .tools/ (checksums verified)
    python lab.py cluster up|down|info   the single-node kind cluster "sba-lab" (its own kubeconfig)
    python lab.py cluster kubeconfig     prints the path of that kubeconfig (for kubectl, helm, terraform)
    python lab.py verify LAB             run a lab's checks, for example: python lab.py verify containers
    python lab.py down LAB               remove what that lab created (exact names and labels only)
    python lab.py list                   the labs and what each needs

Before the first lab, read README.md (Setup and Safety).
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))


def labs() -> dict[str, Path]:
    return {d.name.split('-', 1)[1]: d for d in sorted((ROOT / 'labs').iterdir()) if d.is_dir() and '-' in d.name}


def main(argv: list[str]) -> int:
    if not argv or argv[0] in ('-h', '--help', 'help'):
        print(__doc__)
        return 0
    command, rest = argv[0], argv[1:]
    if command == 'tools':
        return subprocess.call([sys.executable, str(ROOT / 'tools.py'), 'install', *rest])
    from labkit import cleanup, cluster  # noqa: E402 (after sys.path)
    if command == 'cluster':
        action = rest[0] if rest else 'info'
        if action == 'up':
            cluster.up()
            print(f'Cluster {cluster.CLUSTER} is ready. Its kubeconfig: {cluster.kubeconfig()}')
        elif action == 'down':
            cluster.down()
            print(f'Cluster {cluster.CLUSTER} deleted.')
        elif action == 'kubeconfig':
            print(cluster.kubeconfig())
        else:
            print(f'exists: {cluster.exists()}  kubeconfig: {cluster.kubeconfig()}  node image: {cluster.NODE_IMAGE}')
        return 0
    known = labs()
    if command == 'list':
        for name, path in known.items():
            print(f'{name:<24} {path.relative_to(ROOT)}')
        return 0
    if command in ('verify', 'down'):
        if not rest or rest[0] not in known:
            print(f'Name a lab: {", ".join(known)}')
            return 2
        if command == 'down':
            for line in cleanup.lab(rest[0]):
                print('removed', line)
            return 0
        return subprocess.call([sys.executable, '-m', 'pytest', '-p', 'no:cacheprovider', str(known[rest[0]]),
                                *rest[1:]], cwd=ROOT)
    print(f'Unknown command {command!r}.\n{__doc__}')
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
