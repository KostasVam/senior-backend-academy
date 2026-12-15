#!/usr/bin/env python3
"""Downloads the pinned lab tools into .tools/bin next to this file and checks each against its SHA-256.

Nothing is installed system-wide, no PATH is changed and no existing tool is touched. Every version and
checksum below was read from the project's official release page or checksum file on 2026-12-14 (README.md,
Setup). A download whose checksum differs is discarded and the command fails.

    python tools.py install [tool ...]     # all tools when none is named
    python tools.py versions               # pinned versions and what is installed
    python tools.py path                   # prints the .tools/bin directory
    python tools.py --into DIR install     # installs into DIR/bin instead (the Academy's CI uses this)

Standard library only. Windows (amd64) and Linux (amd64) are supported; other platforms are refused.
"""
from __future__ import annotations

import hashlib
import io
import os
import platform
import shutil
import stat
import subprocess
import sys
import tarfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TOOLS = ROOT / '.tools'
BIN = TOOLS / 'bin'
CACHE = TOOLS / 'cache'


def use(directory: Path) -> None:
    global TOOLS, BIN, CACHE
    TOOLS = directory.resolve()
    BIN = TOOLS / 'bin'
    CACHE = TOOLS / 'cache'

# (url, sha256, member inside the archive or None for a bare binary)
PINS: dict[str, dict[str, object]] = {
    'kind': {
        'version': 'v0.33.0',
        'windows': ('https://github.com/kubernetes-sigs/kind/releases/download/v0.33.0/kind-windows-amd64',
                    '4b22adaa135368c5a465d56bbd8e520cbea87272a06ca00b6078e7b81515c9fc', None),
        'linux': ('https://github.com/kubernetes-sigs/kind/releases/download/v0.33.0/kind-linux-amd64',
                  'aee6151561422756b764a4ae28e7f44cda5af5a9eead3cc9985112b1de8d8e0d', None),
        'probe': ['version'],
    },
    'kubectl': {
        'version': 'v1.37.4',
        'windows': ('https://dl.k8s.io/release/v1.37.4/bin/windows/amd64/kubectl.exe',
                    'f167b827e2592ab050128d6d73c6d369fad6e6092b89c27ef1c48b923688acee', None),
        'linux': ('https://dl.k8s.io/release/v1.37.4/bin/linux/amd64/kubectl',
                  'dbb78632a3ce9f64c5dbe98bf4200d3063ef67f806745cdf95caf0e1497f4ca8', None),
        'probe': ['version', '--client'],
    },
    'terraform': {
        'version': '1.17.3',
        'windows': ('https://releases.hashicorp.com/terraform/1.17.3/terraform_1.17.3_windows_amd64.zip',
                    '21755094fca331f6e29c07f8cb43fbf2827416ed35798eea32fcf6dade10b1b9', 'terraform.exe'),
        'linux': ('https://releases.hashicorp.com/terraform/1.17.3/terraform_1.17.3_linux_amd64.zip',
                  'c020da3e2b9e6ab1484119034bfe4233aa2b1669fc10e2455edded020ccd0510', 'terraform'),
        'probe': ['version'],
    },
    'helm': {
        'version': 'v4.3.3',
        'windows': ('https://get.helm.sh/helm-v4.3.3-windows-amd64.zip',
                    'ba71dfd72058f833fdbda342c8679afe934e5685b453c8adb5eea32ed56b8d18', 'windows-amd64/helm.exe'),
        'linux': ('https://get.helm.sh/helm-v4.3.3-linux-amd64.tar.gz',
                  '6cdf79e68da335e67f615c89c9ff090ff4733dbfef5ee8fd5f93ffbdd7460656', 'linux-amd64/helm'),
        'probe': ['version', '--short'],
    },
    'actionlint': {
        'version': 'v1.7.12',
        'windows': ('https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_windows_amd64.zip',
                    '6e7241b51e6817ea6a047693d8e6fed13b31819c9a0dd6c5a726e1592d22f6e9', 'actionlint.exe'),
        'linux': ('https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz',
                  '8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8', 'actionlint'),
        'probe': ['-version'],
    },
    'promtool': {
        'version': 'v3.17.0',
        'windows': ('https://github.com/prometheus/prometheus/releases/download/v3.17.0/prometheus-3.17.0.windows-amd64.zip',
                    '855e5b8faef5b332da9ee49dd18cb14eaa8e215cdccf0a7e54c3f24cec39f3d9',
                    'prometheus-3.17.0.windows-amd64/promtool.exe'),
        'linux': ('https://github.com/prometheus/prometheus/releases/download/v3.17.0/prometheus-3.17.0.linux-amd64.tar.gz',
                  '9a73a05033c76ccec9dba2285eabdd897d347186908fa79417356f915fdb9427',
                  'prometheus-3.17.0.linux-amd64/promtool'),
        'probe': ['--version'],
    },
}


def target_os() -> str:
    machine = platform.machine().lower()
    if machine not in ('amd64', 'x86_64'):
        sys.exit(f'Unsupported architecture {machine!r}: only amd64 is pinned. Install the tools by hand; see '
                 'docs/INFRASTRUCTURE_LAB_SETUP.md.')
    if sys.platform == 'win32':
        return 'windows'
    if sys.platform.startswith('linux'):
        return 'linux'
    sys.exit(f'Unsupported platform {sys.platform!r}: macOS is not verified. See docs/INFRASTRUCTURE_LAB_SETUP.md.')


def exe(name: str) -> Path:
    return BIN / (f'{name}.exe' if sys.platform == 'win32' else name)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch(url: str, expected: str) -> bytes:
    CACHE.mkdir(parents=True, exist_ok=True)
    cached = CACHE / url.rsplit('/', 1)[-1]
    if cached.exists():
        data = cached.read_bytes()
        if sha256(data) == expected:
            return data
        cached.unlink()
    print(f'  downloading {url}')
    curl = shutil.which('curl')
    if curl:
        # The system curl uses the platform's certificate store (Schannel on Windows), which fetches missing
        # intermediate certificates; Python's bundled OpenSSL does not. TLS verification stays on either way.
        r = subprocess.run([curl, '-fsSL', '--proto', '=https', '--max-time', '300', url], capture_output=True, timeout=330)
        if r.returncode != 0:
            raise SystemExit(f'Download failed for {url}: {r.stderr.decode(errors="replace").strip()}')
        data = r.stdout
    else:
        with urllib.request.urlopen(url, timeout=300) as resp:  # noqa: S310 (pinned https URLs only)
            data = resp.read()
    actual = sha256(data)
    if actual != expected:
        raise SystemExit(f'Checksum mismatch for {url}\n  expected {expected}\n  actual   {actual}\nNothing was installed.')
    cached.write_bytes(data)
    return data


def extract(data: bytes, url: str, member: str | None) -> bytes:
    if member is None:
        return data
    if url.endswith('.zip'):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            return z.read(member)
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as t:
        f = t.extractfile(member)
        if f is None:
            raise SystemExit(f'{member} not found in {url}')
        return f.read()


def install(name: str, os_name: str) -> None:
    pin = PINS[name]
    url, digest, member = pin[os_name]  # type: ignore[misc]
    print(f'{name} {pin["version"]}')
    binary = extract(fetch(url, digest), url, member)
    BIN.mkdir(parents=True, exist_ok=True)
    dest = exe(name)
    tmp = dest.with_suffix(dest.suffix + '.part')
    tmp.write_bytes(binary)
    tmp.chmod(tmp.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    os.replace(tmp, dest)
    print(f'  installed {dest}')


def versions() -> None:
    for name, pin in PINS.items():
        path = exe(name)
        if path.exists():
            r = subprocess.run([str(path), *pin['probe']], capture_output=True, text=True, timeout=60)  # type: ignore[misc]
            have = (r.stdout or r.stderr).strip().splitlines()[0] if (r.stdout or r.stderr).strip() else '?'
        else:
            have = 'not installed'
        print(f'{name:<11} pinned {pin["version"]:<9} {have}')
    print(f'docker      not managed here: {shutil.which("docker") or "not found on PATH"}')


def main(argv: list[str]) -> None:
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return
    if argv[0] == '--into' and len(argv) >= 3:
        use(Path(argv[1]))
        argv = argv[2:]
    command, names = argv[0], argv[1:]
    if command == 'path':
        print(BIN)
    elif command == 'versions':
        versions()
    elif command == 'install':
        unknown = [n for n in names if n not in PINS]
        if unknown:
            sys.exit(f'Unknown tool(s): {", ".join(unknown)}. Known: {", ".join(PINS)}')
        os_name = target_os()
        for name in names or list(PINS):
            install(name, os_name)
    else:
        sys.exit(f'Unknown command {command!r}. Use install, versions or path.')


if __name__ == '__main__':
    main(sys.argv[1:])
