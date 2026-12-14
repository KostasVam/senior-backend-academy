"""Removes what one lab created, by exact name or label, and nothing else."""
from __future__ import annotations

import json
import re

from . import cluster, docker, k8s, sh


def lab(name: str, *, volumes: bool = True) -> list[str]:
    """Cleans up lab ``name``: its Compose project, its sba-lab/<name>-… images and its labelled namespaces."""
    done: list[str] = []
    project = f'sba-{name}'
    compose = docker.Compose(project, *_compose_files(name))
    compose.down(volumes=volumes)
    done.append(f'compose project {project}')
    done += [f'left alone: volume {v}' for v in compose.left_behind]
    # Containers a lab started outside Compose (for example a local registry): labelled and named sba-….
    r = docker.docker('ps', '-a', '--filter', f'label={k8s.LABEL}={name}', '--format', '{{.Names}}', check=False)
    for container in sorted(set(r.out.split())):
        if container.startswith('sba-'):
            docker.remove_container(container)
            done.append(f'container {container}')
    r = docker.docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}', check=False)
    for tag in sorted(set(r.out.split())):
        local = re.sub(r'^(127\.0\.0\.1|localhost):\d+/', '', tag)
        if docker.IMAGE.match(tag) and local.startswith(f'sba-lab/{name}'):
            docker.remove_image(tag)
            done.append(f'image {tag}')
    if cluster.exists() and cluster.kubeconfig().is_file():
        data = json.loads(cluster.kubectl('get', 'namespaces', '-l', f'{k8s.LABEL}={name}', '-o', 'json').out)
        for item in data.get('items', []):
            ns = item['metadata']['name']
            k8s.delete_namespace(ns, wait=False)
            done.append(f'namespace {ns}')
        # Cluster-wide objects a lab created (named sba-… and labelled), which deleting a namespace does not remove.
        for kind in ('clusterrolebindings', 'clusterroles'):
            objs = json.loads(cluster.kubectl('get', kind, '-l', f'{k8s.LABEL}={name}', '-o', 'json').out)
            for item in objs.get('items', []):
                obj = item['metadata']['name']
                if obj.startswith('sba-'):
                    cluster.kubectl('delete', kind, obj, '--ignore-not-found')
                    done.append(f'{kind[:-1]} {obj}')
    return done


def _compose_files(name: str) -> list[str]:
    for d in sorted((sh.ROOT / 'labs').glob('*')):
        if d.name.endswith(name) or d.name.split('-', 1)[-1] == name:
            files = [str(p) for p in (d / 'compose.yaml', d / 'compose.yml') if p.is_file()]
            if files:
                return files[:1]
    return []
