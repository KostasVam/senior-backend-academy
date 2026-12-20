"""Kubernetes helpers that work inside one labelled namespace at a time."""
from __future__ import annotations

import contextlib
import json
import re
import socket
import subprocess
import time
from pathlib import Path
from typing import Any, Iterator

from . import cluster, sh

LABEL = 'academy.lab'
NAME = re.compile(r'^sba-[a-z0-9-]{1,40}$')


def namespace_name(lab: str, suffix: str = '') -> str:
    name = f'sba-{lab}' + (f'-{suffix}' if suffix else '')
    if not NAME.match(name):
        raise ValueError(f'invalid lab namespace {name!r}')
    return name


def create_namespace(name: str, lab: str) -> None:
    if not NAME.match(name):
        raise ValueError(f'refusing to create {name!r}: lab namespaces start with sba-')
    manifest = json.dumps({'apiVersion': 'v1', 'kind': 'Namespace',
                           'metadata': {'name': name, 'labels': {LABEL: lab}}})
    cluster.kubectl('apply', '-f', '-', stdin=manifest)


def delete_namespace(name: str, *, wait: bool = True) -> None:
    """Deletes one lab namespace by exact name, and only if it carries the lab label."""
    if not NAME.match(name):
        raise ValueError(f'refusing to delete {name!r}: only sba- namespaces are lab namespaces')
    r = cluster.kubectl('get', 'namespace', name, '-o', 'json', check=False)
    if not r.ok:
        return
    labels = json.loads(r.out).get('metadata', {}).get('labels', {})
    if LABEL not in labels:
        raise ValueError(f'refusing to delete {name!r}: it has no {LABEL} label, so the lab did not create it')
    # A namespace still terminating from an earlier run can finish between the check above and this call; it is
    # then already gone, which is what this function is for.
    cluster.kubectl('delete', 'namespace', name, '--ignore-not-found', f'--wait={"true" if wait else "false"}',
                    timeout=300)


@contextlib.contextmanager
def namespace(lab: str, suffix: str = '', *, keep: bool = False) -> Iterator[str]:
    name = namespace_name(lab, suffix)
    delete_namespace(name)
    create_namespace(name, lab)
    try:
        yield name
    finally:
        if not keep:
            delete_namespace(name, wait=False)


def delete_cluster_objects(lab: str) -> list[str]:
    """Deletes the cluster-wide RBAC objects a lab created, by exact name, and only those named sba-… and labelled
    for the lab. Deleting a namespace does not remove them."""
    done = []
    for kind in ('clusterrolebindings', 'clusterroles'):
        objs = json.loads(cluster.kubectl('get', kind, '-l', f'{LABEL}={lab}', '-o', 'json').out)
        for item in objs.get('items', []):
            obj = item['metadata']['name']
            if obj.startswith('sba-'):
                cluster.kubectl('delete', kind, obj, '--ignore-not-found')
                done.append(f'{kind[:-1]} {obj}')
    return done

def apply(path: Path | str, ns: str) -> sh.Result:
    return cluster.kubectl('apply', '-n', ns, '-f', str(path), timeout=180)


def get(kind: str, ns: str, name: str = '', selector: str = '') -> Any:
    args = ['get', kind, '-n', ns, '-o', 'json']
    if name:
        args.insert(2, name)
    if selector:
        args += ['-l', selector]
    return json.loads(cluster.kubectl(*args).out)


def rollout(kind_name: str, ns: str, timeout_s: int = 180) -> sh.Result:
    return cluster.kubectl('rollout', 'status', kind_name, '-n', ns, f'--timeout={timeout_s}s', check=False,
                           timeout=timeout_s + 30)


def events(ns: str) -> list[dict[str, Any]]:
    data = json.loads(cluster.kubectl('get', 'events', '-n', ns, '-o', 'json').out)
    return sorted(data.get('items', []), key=lambda e: e.get('lastTimestamp') or e.get('eventTime') or '')


def wait_for(predicate, timeout_s: float, interval: float = 2.0, what: str = 'condition'):
    deadline = time.monotonic() + timeout_s
    last = None
    while time.monotonic() < deadline:
        last = predicate()
        if last:
            return last
        time.sleep(interval)
    raise TimeoutError(f'{what} not reached within {timeout_s:.0f} s (last value: {last!r})')


def free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


@contextlib.contextmanager
def port_forward(target: str, ns: str, remote_port: int) -> Iterator[int]:
    """kubectl port-forward bound to 127.0.0.1; yields the local port."""
    path = cluster.guard()
    port = free_port()
    proc = subprocess.Popen([sh.tool('kubectl'), '--kubeconfig', str(path), '--context', cluster.CONTEXT,
                             'port-forward', '--address', '127.0.0.1', '-n', ns, target, f'{port}:{remote_port}'],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    try:
        def ready() -> bool:
            with socket.socket() as s:
                s.settimeout(0.5)
                return s.connect_ex(('127.0.0.1', port)) == 0
        wait_for(ready, 30, 0.5, f'port-forward to {target}')
        yield port
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()


def probe_diagnostics(ns: str, name: str, log_lines: int = 20) -> str:
    """A bounded description of a probe Pod that did not finish: its phase, each container's waiting or
    terminated reason and exit code, the Pod's own events and the last lines of its log. Read-only, best
    effort, and free of secrets: the probe Pods run test commands with no credentials."""
    lines: list[str] = [f'Diagnostics for Pod {ns}/{name}:']
    uid = None
    try:
        pod = json.loads(cluster.kubectl('get', 'pod', name, '-n', ns, '-o', 'json', check=False).out or '{}')
        uid = (pod.get('metadata') or {}).get('uid')
        status = pod.get('status', {})
        lines.append(f'  phase: {status.get("phase", "unknown")}')
        for c in (status.get('initContainerStatuses') or []) + (status.get('containerStatuses') or []):
            for kind, detail in (c.get('state') or {}).items():
                reason = (detail or {}).get('reason', '')
                code = (detail or {}).get('exitCode')
                message = ((detail or {}).get('message') or '')[:200]
                lines.append(f'  container {c.get("name")}: {kind} {reason} {"" if code is None else f"exit {code}"} {message}'.rstrip())
        for cond in status.get('conditions') or []:
            if cond.get('status') != 'True':
                lines.append(f'  condition {cond.get("type")}: {cond.get("reason", "")} {(cond.get("message") or "")[:200]}'.rstrip())
    except Exception as error:  # noqa: BLE001 - diagnostics must never hide the original timeout
        lines.append(f'  pod status unavailable: {type(error).__name__}')
    try:
        # By uid when known: earlier probe Pods of the same name leave events in the namespace.
        def mine(e: dict) -> bool:
            obj = e.get('involvedObject') or {}
            return obj.get('uid') == uid if uid else obj.get('name') == name
        own = [e for e in events(ns) if mine(e)][-10:]
        for e in own:
            lines.append(f'  event {e.get("type", "")} {e.get("reason", "")}: {(e.get("message") or "")[:200]}')
        if not own:
            lines.append('  no events for the Pod')
    except Exception as error:  # noqa: BLE001
        lines.append(f'  events unavailable: {type(error).__name__}')
    try:
        logs = cluster.kubectl('logs', name, '-n', ns, f'--tail={log_lines}', check=False)
        tail = (logs.out or '').strip().splitlines()[-log_lines:]
        lines.append('  log tail:' if tail else '  no log output')
        lines.extend(f'    {line[:200]}' for line in tail)
    except Exception as error:  # noqa: BLE001
        lines.append(f'  log unavailable: {type(error).__name__}')
    return '\n'.join(lines)


def probe_pod(ns: str, command: list[str], *, image: str, name: str = 'sba-probe', timeout_s: int = 90,
              labels: str = '') -> sh.Result:
    """Runs a short-lived Pod in the namespace and returns its exit code and output (used to test in-cluster
    networking). The Pod is created, waited for until it has finished, read and deleted. `kubectl run -i --rm` is
    not used: it attaches after the container has started and loses the output of a command that ends first."""
    cluster.kubectl('delete', 'pod', name, '-n', ns, '--ignore-not-found', '--wait=true', timeout=120)
    all_labels = f'{LABEL}=probe' + (f',{labels}' if labels else '')
    cluster.kubectl('run', name, '-n', ns, '--restart=Never', f'--image={image}', f'--labels={all_labels}',
                    '--command', '--', *command)
    try:
        def finished():
            pod = get('pod', ns, name)
            return pod if pod.get('status', {}).get('phase') in ('Succeeded', 'Failed') else None
        try:
            pod = wait_for(finished, timeout_s, 1, f'probe Pod {name} to finish')
        except TimeoutError as timeout:
            # Part 9B (P9B.11 C): say why before the Pod is deleted, instead of a bare "last value: None".
            raise TimeoutError(f'{timeout}\n{probe_diagnostics(ns, name)}') from None
        state = pod['status']['containerStatuses'][0]['state'].get('terminated') or {}
        logs = cluster.kubectl('logs', name, '-n', ns, check=False)
        return sh.Result(int(state.get('exitCode', 1)), logs.out, logs.err)
    finally:
        cluster.kubectl('delete', 'pod', name, '-n', ns, '--ignore-not-found', '--wait=false', check=False)
