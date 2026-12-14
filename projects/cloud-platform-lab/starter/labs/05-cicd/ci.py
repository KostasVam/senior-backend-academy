#!/usr/bin/env python3
"""The pipeline's steps for the orders service. Your workflow (pipeline.yml) decides when each one runs and wires
their outputs together; this script does one step at a time and records what it did.

    ci.py build   --version V                 build sba-lab/cicd-orders:V, save it to $LAB_ARTIFACTS/image.tar
                                              outputs: image, image_id
    ci.py load    --expect-id ID              load image.tar; fail unless it is exactly image ID
                                              outputs: image
    ci.py test    --image IMAGE               run the unit tests inside that image
    ci.py publish --image IMAGE               upload image.tar to the registry ($LAB_REGISTRY)
                                              outputs: digest, ref
    ci.py promote --digest D --to ENV         point the registry tag ENV at digest D (no rebuild, no re-push)
    ci.py render  --digest D --to ENV         write $LAB_ARTIFACTS/deploy-ENV.yaml with the image pinned by digest
    ci.py registry up|down|tags               a local registry on 127.0.0.1 (no credentials)

Outputs are name=value lines appended to $GITHUB_OUTPUT, as GitHub Actions expects. Every step also appends a line
to a ledger (step, job, image id; $LAB_LEDGER, else $LAB_ARTIFACTS/ledger.jsonl), which the lab's checks read
to see what really ran.
No credentials are used anywhere, and none must be added.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import re
import subprocess
import sys
import tarfile
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPOSITORY = 'sba-lab/cicd-orders'
REGISTRY_CONTAINER = 'sba-cicd-registry'
REGISTRY_IMAGE = 'registry:3@sha256:478f5cb50b0be69cec368703677c25cfc92f69b47dc35ad0d79f797f461f00d2'
MANIFEST_TYPES = ', '.join([
    'application/vnd.oci.image.index.v1+json', 'application/vnd.oci.image.manifest.v1+json',
    'application/vnd.docker.distribution.manifest.list.v2+json',
    'application/vnd.docker.distribution.manifest.v2+json',
])


def docker(*args: str, capture: bool = True) -> str:
    r = subprocess.run(['docker', *args], capture_output=capture, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        sys.exit(f'docker {" ".join(args)} failed:\n{(r.stdout or "") + (r.stderr or "")}')
    return (r.stdout or '').strip()


def artifacts() -> Path:
    path = Path(os.environ.get('LAB_ARTIFACTS') or HERE / '.artifacts')
    path.mkdir(parents=True, exist_ok=True)
    return path


def record(step: str, **fields: str) -> None:
    entry = {'step': step, 'job': os.environ.get('GITHUB_JOB', ''), **fields}
    ledger = Path(os.environ.get('LAB_LEDGER') or artifacts() / 'ledger.jsonl')
    with open(ledger, 'a', encoding='utf-8') as f:
        f.write(json.dumps(entry) + '\n')


def output(**values: str) -> None:
    path = os.environ.get('GITHUB_OUTPUT')
    for k, v in values.items():
        print(f'{k}={v}')
        if path:
            with open(path, 'a', encoding='utf-8') as f:
                f.write(f'{k}={v}\n')


def image_id(image: str) -> str:
    return docker('image', 'inspect', image, '--format', '{{.Id}}')


def registry() -> str:
    value = os.environ.get('LAB_REGISTRY', '')
    if not re.fullmatch(r'(127\.0\.0\.1|localhost):\d+', value):
        sys.exit('LAB_REGISTRY must be a local registry, host:port on 127.0.0.1 or localhost (ci.py registry up).')
    return value


def build(version: str) -> None:
    if not re.fullmatch(r'[A-Za-z0-9._-]{1,64}', version):
        sys.exit(f'invalid version {version!r}')
    image = f'{REPOSITORY}:{version}'
    docker('build', '--build-arg', f'APP_VERSION={version}', '-t', image, str(HERE / 'service'), capture=False)
    docker('save', '-o', str(artifacts() / 'image.tar'), image)
    ident = image_id(image)
    record('build', image=image, image_id=ident)
    output(image=image, image_id=ident)


def load(expect_id: str) -> None:
    tar = artifacts() / 'image.tar'
    if not tar.is_file():
        sys.exit(f'no image artifact at {tar}: download the build job\'s artifact first')
    loaded = docker('load', '-i', str(tar))
    image = loaded.split('Loaded image:')[-1].strip().splitlines()[0].strip()
    ident = image_id(image)
    if ident != expect_id:
        sys.exit(f'the artifact is {ident}, not the image the build job produced ({expect_id})')
    record('load', image=image, image_id=ident)
    output(image=image)


def test(image: str) -> None:
    docker('run', '--rm', '--entrypoint', 'python', image, '-m', 'unittest', '-v', 'unit_checks', capture=False)
    record('test', image=image, image_id=image_id(image))


def manifest_digest(reg: str, reference: str) -> str:
    req = urllib.request.Request(f'http://{reg}/v2/{REPOSITORY}/manifests/{reference}', method='HEAD',
                                 headers={'Accept': MANIFEST_TYPES})
    with urllib.request.urlopen(req, timeout=10) as r:
        return r.headers['Docker-Content-Digest']


def publish(image: str) -> None:
    """Uploads the image archive the build produced (an OCI layout, as `docker save` writes it) to the registry, blob
    by blob and then its manifest, as `crane push` or `skopeo copy` would. The bytes published are the archive's, so
    the digest is the one the build produced; the daemon is not involved, so it needs no route to the registry."""
    reg = registry()
    tar_path = artifacts() / 'image.tar'
    if not tar_path.is_file():
        sys.exit(f'no image archive at {tar_path}: publish what the build produced')
    tag = image.rsplit(':', 1)[1]
    with tarfile.open(tar_path) as tar:
        def blob(digest: str) -> bytes:
            return tar.extractfile(f'blobs/sha256/{digest.split(":", 1)[1]}').read()
        names = set(tar.getnames())
        index = json.loads(tar.extractfile('index.json').read())
        descriptor, chain = platform_manifest(index['manifests'][0], blob, names)
        manifest_bytes = blob(descriptor['digest'])
        manifest = json.loads(manifest_bytes)
        ident = image_id(image)
        if ident not in (manifest['config']['digest'], *chain):
            sys.exit(f'{image} ({ident}) is not the image in {tar_path.name}: publish the image that was tested')
        for part in [manifest['config'], *manifest['layers']]:
            upload_blob(reg, part['digest'], blob(part['digest']))
    put = urllib.request.Request(f'http://{reg}/v2/{REPOSITORY}/manifests/{tag}', data=manifest_bytes, method='PUT',
                                 headers={'Content-Type': descriptor['mediaType']})
    with urllib.request.urlopen(put, timeout=30) as r:
        digest = r.headers['Docker-Content-Digest']
    record('publish', image=image, image_id=ident, digest=digest)
    output(digest=digest, ref=f'{reg}/{REPOSITORY}@{digest}')


INDEX_TYPES = ('application/vnd.oci.image.index.v1+json', 'application/vnd.docker.distribution.manifest.list.v2+json')
ARCHITECTURES = {'x86_64': 'amd64', 'amd64': 'amd64', 'aarch64': 'arm64', 'arm64': 'arm64'}


def platform_manifest(descriptor: dict, blob, names: set[str]) -> tuple[dict, list[str]]:
    """The image manifest to publish. With the classic image store the archive's index names it directly. With the
    containerd image store (the default for new Docker Engine 29 installations) it names an image index, which lists
    one manifest per platform and possibly attestation manifests; the archive holds the blobs of this platform only.
    Returns that manifest's descriptor and the digests passed on the way (any of them can be the local image ID)."""
    chain = [descriptor['digest']]
    while descriptor.get('mediaType') in INDEX_TYPES:
        children = json.loads(blob(descriptor['digest']))['manifests']
        images = [m for m in children
                  if (m.get('annotations') or {}).get('vnd.docker.reference.type') != 'attestation-manifest'
                  and f'blobs/sha256/{m["digest"].split(":", 1)[1]}' in names]
        arch = ARCHITECTURES.get(platform.machine().lower())
        here = [m for m in images if (m.get('platform') or {}).get('architecture') == arch] or images
        if len(here) != 1:
            sys.exit(f'expected one image manifest for this platform in the archive, found {len(here)}')
        descriptor = here[0]
        chain.append(descriptor['digest'])
    return descriptor, chain


def upload_blob(reg: str, digest: str, data: bytes) -> None:
    head = urllib.request.Request(f'http://{reg}/v2/{REPOSITORY}/blobs/{digest}', method='HEAD')
    try:
        with urllib.request.urlopen(head, timeout=10):
            return  # already there
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
    start = urllib.request.Request(f'http://{reg}/v2/{REPOSITORY}/blobs/uploads/', data=b'', method='POST')
    with urllib.request.urlopen(start, timeout=10) as r:
        location = r.headers['Location']
    if location.startswith('/'):
        location = f'http://{reg}{location}'
    sep = '&' if '?' in location else '?'
    put = urllib.request.Request(f'{location}{sep}digest={digest}', data=data, method='PUT',
                                 headers={'Content-Type': 'application/octet-stream'})
    with urllib.request.urlopen(put, timeout=300):
        pass


def check_digest(digest: str) -> None:
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', digest or ''):
        sys.exit(f'an image digest (sha256:...) is required, not {digest!r}: promote what was tested, never a tag')


def promote(digest: str, environment: str) -> None:
    reg = registry()
    check_digest(digest)
    if environment not in ('staging', 'production'):
        sys.exit('--to staging or production')
    get = urllib.request.Request(f'http://{reg}/v2/{REPOSITORY}/manifests/{digest}', headers={'Accept': MANIFEST_TYPES})
    with urllib.request.urlopen(get, timeout=10) as r:
        body, media_type = r.read(), r.headers['Content-Type']
    put = urllib.request.Request(f'http://{reg}/v2/{REPOSITORY}/manifests/{environment}', data=body, method='PUT',
                                 headers={'Content-Type': media_type})
    with urllib.request.urlopen(put, timeout=10):
        pass
    record('promote', digest=digest, environment=environment)
    output(promoted=f'{reg}/{REPOSITORY}:{environment}')


def render(digest: str, environment: str) -> None:
    check_digest(digest)
    path = artifacts() / f'deploy-{environment}.yaml'
    path.write_text(f'''apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders
  labels: {{app.kubernetes.io/name: orders, environment: {environment}}}
spec:
  replicas: {2 if environment == 'staging' else 3}
  selector:
    matchLabels: {{app.kubernetes.io/name: orders}}
  template:
    metadata:
      labels: {{app.kubernetes.io/name: orders}}
    spec:
      containers:
        - name: orders
          image: {REPOSITORY}@{digest}
''', encoding='utf-8')
    record('render', digest=digest, environment=environment)
    output(manifest=str(path))


def registry_cmd(action: str) -> None:
    if action == 'up':
        existing = subprocess.run(['docker', 'ps', '-aq', '--filter', f'name=^{REGISTRY_CONTAINER}$'],
                                  capture_output=True, text=True).stdout.strip()
        if not existing:
            docker('run', '-d', '--name', REGISTRY_CONTAINER, '--label', 'academy.lab=cicd', '-p', '127.0.0.1::5000',
                   REGISTRY_IMAGE)
        port = docker('port', REGISTRY_CONTAINER, '5000').split()[0].rsplit(':', 1)[1]
        print(f'LAB_REGISTRY=127.0.0.1:{port}')
    elif action == 'down':
        subprocess.run(['docker', 'rm', '--force', '--volumes', REGISTRY_CONTAINER], capture_output=True)
        print(f'removed {REGISTRY_CONTAINER}')
    else:
        with urllib.request.urlopen(f'http://{registry()}/v2/{REPOSITORY}/tags/list', timeout=10) as r:
            print(json.dumps(json.loads(r.read()).get('tags') or []))


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest='command', required=True)
    sub.add_parser('build').add_argument('--version', required=True)
    sub.add_parser('load').add_argument('--expect-id', required=True)
    sub.add_parser('test').add_argument('--image', required=True)
    sub.add_parser('publish').add_argument('--image', required=True)
    for name in ('promote', 'render'):
        sp = sub.add_parser(name)
        sp.add_argument('--digest', required=True)
        sp.add_argument('--to', required=True)
    sub.add_parser('registry').add_argument('action', choices=['up', 'down', 'tags'])
    a = p.parse_args()
    {'build': lambda: build(a.version), 'load': lambda: load(a.expect_id), 'test': lambda: test(a.image),
     'publish': lambda: publish(a.image), 'promote': lambda: promote(a.digest, a.to),
     'render': lambda: render(a.digest, a.to), 'registry': lambda: registry_cmd(a.action)}[a.command]()


if __name__ == '__main__':
    main()
