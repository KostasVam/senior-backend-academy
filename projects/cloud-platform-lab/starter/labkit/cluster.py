"""The lab's one Kubernetes cluster, and the guard that keeps every command on it.

The cluster is a single-node kind cluster named ``sba-lab``. Its kubeconfig is written to the lab's own state
directory, never to ~/.kube/config, and every kubectl, helm and terraform call names both that file and the
context ``kind-sba-lab``. Before anything runs, ``guard()`` checks that the file holds exactly that context and that its
API server is on this machine's loopback address, so a lab can never act on a cloud or work cluster even if
the file were replaced.

One node on one machine is a learning environment, not high availability.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from urllib.parse import urlparse

from . import sh

CLUSTER = 'sba-lab'
CONTEXT = f'kind-{CLUSTER}'
# kind v0.33.0's default node image, pinned by digest as its release notes publish it.
NODE_IMAGE = 'kindest/node:v1.37.0@sha256:a1ed56cfb0e7b93589bdf97c8cd566405a265939e3620fc4f5de89adff580ae5'
LOOPBACK = {'127.0.0.1', 'localhost', '::1'}

KIND_CONFIG = f"""\
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
name: {CLUSTER}
networking:
  apiServerAddress: "127.0.0.1"
nodes:
  - role: control-plane
    image: {NODE_IMAGE}
    labels:
      academy.lab: "true"
"""


class UnsafeTarget(RuntimeError):
    """Raised instead of running a command against anything but the lab cluster."""


def kubeconfig() -> Path:
    return sh.state_dir() / f'{CLUSTER}.kubeconfig'


def exists() -> bool:
    r = sh.run([sh.tool('kind'), 'get', 'clusters'], check=False, timeout=60)
    return r.ok and CLUSTER in r.out.split()


def guard() -> Path:
    """Returns the lab kubeconfig after checking it points only at the local lab cluster."""
    path = kubeconfig()
    if not path.is_file():
        raise UnsafeTarget(f'No lab cluster kubeconfig at {path}. Run "python lab.py cluster up" first.')
    r = sh.run([sh.tool('kubectl'), 'config', 'view', '--kubeconfig', str(path), '--raw', '-o', 'json'], timeout=30)
    cfg = json.loads(r.out)
    contexts = {c['name']: c['context'] for c in cfg.get('contexts', [])}
    if set(contexts) != {CONTEXT}:
        raise UnsafeTarget(f'The lab kubeconfig must hold only the context {CONTEXT}; it holds {sorted(contexts)}.')
    cluster_name = contexts[CONTEXT].get('cluster')
    servers = [c['cluster'].get('server', '') for c in cfg.get('clusters', []) if c['name'] == cluster_name]
    host = urlparse(servers[0]).hostname if servers else None
    if host not in LOOPBACK:
        raise UnsafeTarget(f'The lab cluster API server must be on this machine (127.0.0.1); it is {host!r}.')
    return path


def up() -> None:
    """Creates the cluster if it does not exist. Idempotent."""
    if exists():
        if not kubeconfig().is_file():
            sh.run([sh.tool('kind'), 'export', 'kubeconfig', '--name', CLUSTER, '--kubeconfig', str(kubeconfig())])
        guard()
        return
    config = sh.state_dir() / 'kind-config.yaml'
    config.write_text(KIND_CONFIG, encoding='utf-8')
    sh.run([sh.tool('kind'), 'create', 'cluster', '--config', str(config), '--kubeconfig', str(kubeconfig()),
            '--wait', '180s'], timeout=600)
    guard()


def down() -> None:
    """Deletes the lab cluster, and nothing else, by its exact name."""
    if exists():
        sh.run([sh.tool('kind'), 'delete', 'cluster', '--name', CLUSTER, '--kubeconfig', str(kubeconfig())],
               timeout=300)
    if kubeconfig().is_file():
        kubeconfig().unlink()


def kubectl(*args: str, check: bool = True, stdin: str | None = None, timeout: float = 120) -> sh.Result:
    path = guard()
    return sh.run([sh.tool('kubectl'), '--kubeconfig', str(path), '--context', CONTEXT, *args],
                  check=check, stdin=stdin, timeout=timeout)


def env() -> dict[str, str]:
    """Environment for tools that read KUBECONFIG (helm, terraform): the lab file only."""
    path = guard()
    out = dict(os.environ)
    out['KUBECONFIG'] = str(path)
    return out


def load_image(image: str) -> None:
    """Copies a locally built image into the cluster's node (no registry needed)."""
    sh.run([sh.tool('kind'), 'load', 'docker-image', image, '--name', CLUSTER], timeout=600)
