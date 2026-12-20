"""Lab 02 checks: build, cache, runtime user, signals, health, networking, persistence, configuration, secrets."""
from __future__ import annotations

import json
import re
import secrets
import shutil
import tempfile
import time
import urllib.request
from pathlib import Path

import pytest
import yaml

from labkit import sh
from labkit.docker import Compose, build, docker, image_store, remove_image

LAB = Path(__file__).resolve().parent
APP = sh.ROOT / 'app'
PROJECT = 'sba-containers'
IMAGE = 'sba-lab/containers-ferry:1'
CACHE_IMAGE = 'sba-lab/containers-cachetest:1'
BUILD_STAGE_IMAGE = 'sba-lab/containers-ferry-build:1'
# The course's reference record (image store, image MB, build stage MB), measured on the machine named in
# docs/INFRASTRUCTURE_LAB_VERIFICATION.md. Only this exact record is skipped on a Docker with another image store.
REFERENCE_RECORD = ('containerd', 141.2, 296.5)


def password_file() -> Path:
    path = LAB / 'secrets' / 'db_password.txt'
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_urlsafe(18), encoding='utf-8')
    return path


@pytest.fixture(scope='module')
def stack():
    password_file()
    compose = Compose(PROJECT, LAB / 'compose.yaml')
    compose.down(volumes=True)
    up = compose.up(build=True, timeout=900)
    try:
        assert up.ok, f'the stack did not become healthy:\n{up.text[-3000:]}\n{compose.logs("app")[-3000:]}'
        yield compose
    finally:
        compose.down(volumes=True)


def base_url(stack: Compose) -> str:
    binding = stack('port', 'app', '8080').out.split()[0]
    return f'http://{binding}'


def http(method: str, url: str, body: object | None = None, timeout: float = 10):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read() or b'null')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'null')


def container_id(stack: Compose, service: str) -> str:
    return stack('ps', '-q', service).out.strip()


def test_app_is_healthy_and_reaches_the_database_by_service_name(stack):
    url = base_url(stack)
    status, health = http('GET', f'{url}/actuator/health/readiness')
    assert status == 200 and health.get('status') == 'UP'
    status, sailings = http('GET', f'{url}/sailings?from=PIR&to=HER&date={time.strftime("%Y-%m-%d", time.gmtime(time.time() + 2 * 86400))}')
    assert status == 200 and len(sailings) >= 1, 'the catalogue comes from PostgreSQL; the service did not read it'


def test_published_only_on_loopback(stack):
    bindings = stack('port', 'app', '8080').out.split()
    assert bindings and all(b.startswith('127.0.0.1:') for b in bindings), bindings


def test_runs_as_non_root(stack):
    uid = stack.exec('app', 'id', '-u').out.strip()
    assert uid.isdigit() and int(uid) != 0, f'the service runs as uid {uid!r}'


def test_runtime_image_holds_no_build_tools_or_sources(stack):
    r = docker('run', '--rm', '--entrypoint', 'sh', IMAGE, '-c',
               'command -v mvn >/dev/null && echo has-maven; command -v javac >/dev/null && echo has-javac; '
               'ls / /app 2>/dev/null | grep -qx src && echo has-src; true', check=False)
    assert r.out.strip() == '', f'the runtime image still has: {r.out.split()}'


def test_secret_is_in_no_image_layer_or_environment(stack):
    password = password_file().read_text(encoding='utf-8').strip()
    history = docker('history', '--no-trunc', '--format', '{{.CreatedBy}}', IMAGE).out
    image_env = json.loads(docker('image', 'inspect', IMAGE, '--format', '{{json .Config.Env}}').out) or []
    container_env = json.loads(docker('inspect', container_id(stack, 'app'), '--format', '{{json .Config.Env}}').out)
    assert password not in history, 'the database password appears in the image history'
    assert not re.search(r'PASSWORD(?!_FILE)\w*[= ]\S', history, re.I), 'a password is set while building the image'
    for where, env in (('image', image_env), ('container', container_env or [])):
        assert not any(password in e for e in env), f'the database password is in the {where} environment'
        named = [e.split('=', 1)[0] for e in env if 'PASSWORD' in e.split('=', 1)[0].upper()
                 and not e.split('=', 1)[0].upper().endswith('_FILE')]
        assert not named, f'the {where} environment sets {named}; pass the password as a mounted file'


def test_data_survives_container_recreation(stack):
    url = base_url(stack)
    date = time.strftime('%Y-%m-%d', time.gmtime(time.time() + 3 * 86400))
    sailing = http('GET', f'{url}/sailings?from=PIR&to=JTR&date={date}')[1][0]
    status, held = http('POST', f'{url}/reservations',
                        {'sailingId': sailing['sailingId'], 'category': 'SEAT', 'passengers': ['Test Passenger']})
    assert status == 201, held
    stack('down', '--timeout', '20')                       # containers and network go; the named volume stays
    up = stack.up(timeout=600)
    assert up.ok, up.text[-2000:]
    status, again = http('GET', f'{base_url(stack)}/reservations/{held["id"]}')
    assert status == 200 and again['id'] == held['id'], 'the reservation did not survive recreating the containers'


def test_sigterm_reaches_the_jvm_and_shutdown_is_graceful(stack):
    cid = container_id(stack, 'app')
    started = time.monotonic()
    stack('stop', '--timeout', '30', 'app')
    took = time.monotonic() - started
    state = json.loads(docker('inspect', cid, '--format', '{{json .State}}').out)
    logs = docker('logs', cid, check=False).text
    try:
        assert state['ExitCode'] != 137, 'the container was killed after the timeout: SIGTERM did not reach Java'
        assert took < 25, f'stopping took {took:.1f} s'
        assert re.search(r'graceful shutdown', logs, re.I), 'no graceful shutdown in the logs'
    finally:
        stack.up('app', timeout=600)


def test_misconfiguration_fails_fast_and_says_why(stack):
    started = time.monotonic()
    r = stack('run', '--rm', '--no-deps', '-e', 'SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/no_such_db', 'app',
              check=False, timeout=240)
    took = time.monotonic() - started
    assert r.code != 0, 'the service started against a database that does not exist'
    assert took < 180, f'it took {took:.0f} s to fail'
    assert 'no_such_db' in r.text, 'the failure does not name the cause'


def build_plain(context: Path, tag: str) -> str:
    r = build('--progress=plain', '-t', tag, str(context), timeout=1200)
    assert r.ok, r.text[-3000:]
    return r.text


def steps(output: str) -> dict[str, str]:
    """Maps each build step's instruction to its outcome: 'CACHED' or 'RUN'."""
    names: dict[str, str] = {}
    outcome: dict[str, str] = {}
    for m in re.finditer(r'^#(\d+) \[([^\]]+)\] (.+)$', output, re.M):
        names[m.group(1)] = m.group(3).strip()
    for num in names:
        outcome[names[num]] = 'CACHED' if re.search(rf'^#{num} CACHED$', output, re.M) else 'RUN'
    return outcome


@pytest.fixture(scope='module')
def build_copy():
    tmp = Path(tempfile.mkdtemp(prefix='sba-lab-build-'))
    copy = tmp / 'app'
    shutil.copytree(APP, copy, ignore=shutil.ignore_patterns('target', '.git'))
    build_plain(copy, CACHE_IMAGE)
    try:
        yield copy
    finally:
        remove_image(CACHE_IMAGE)
        shutil.rmtree(tmp, ignore_errors=True)


def test_dependency_layer_survives_a_source_change(build_copy):
    source = next((build_copy / 'src').rglob('FerryApplication.java'))
    source.write_text(source.read_text(encoding='utf-8') + f'\n// edit {time.time()}\n', encoding='utf-8')
    outcome = steps(build_plain(build_copy, CACHE_IMAGE))
    maven = {k: v for k, v in outcome.items() if 'mvn' in k}
    assert any('dependency' in k and v == 'CACHED' for k, v in maven.items()), \
        f'the dependency download ran again after a source edit: {maven}'
    assert any('package' in k and v == 'RUN' for k, v in maven.items()), f'the source was not recompiled: {maven}'


def test_ignored_files_do_not_reach_the_build(build_copy):
    junk = build_copy / 'target' / 'junk.bin'
    junk.parent.mkdir(exist_ok=True)
    junk.write_bytes(b'\0' * (5 * 1024 * 1024))
    (build_copy / '.env').write_text('SECRET=not-for-the-image\n', encoding='utf-8')
    out = build_plain(build_copy, CACHE_IMAGE)
    outcome = steps(out)
    assert all(v == 'CACHED' for k, v in outcome.items() if k.startswith(('COPY', 'RUN'))), \
        f'an ignored file changed the build: {outcome}'
    sizes = [float(m.group(1)) * {'B': 1e-6, 'kB': 1e-3, 'MB': 1}[m.group(2)]
             for m in re.finditer(r'transferring context: ([\d.]+)(B|kB|MB)', out)]
    assert sizes and max(sizes) < 1.0, f'the build context is {max(sizes or [0]):.1f} MB: target/ was sent'


def test_report_matches_the_measured_image(stack):
    report = yaml.safe_load((LAB / 'report.yaml').read_text(encoding='utf-8')) or {}
    actual = int(docker('image', 'inspect', IMAGE, '--format', '{{.Size}}').out.strip()) / 1e6
    # The build stage alone, as the README measures it (its layers are cached by the build of the image).
    r = build('--target', 'build', '-t', BUILD_STAGE_IMAGE, str(sh.ROOT / 'app'), timeout=1200)
    assert r.ok, r.text[-3000:]
    try:
        stage = int(docker('image', 'inspect', BUILD_STAGE_IMAGE, '--format', '{{.Size}}').out.strip()) / 1e6
    finally:
        remove_image(BUILD_STAGE_IMAGE)
    store = image_store()
    print(f'measured: image {actual:.1f} MB, build stage {stage:.1f} MB, image store {store}')
    assert stage > actual, 'the build stage should be the larger one'
    text = str(report.get('not_proven_by_size_or_user') or '')
    assert len(text.split()) >= 8, 'say what image size and a non-root user do not prove'
    # Part 9B (P9B.11 D): sizes are compared only with sizes from the same image store. `docker image inspect`
    # reports different figures for the same image in the containerd store and in the classic overlay2 store.
    stated_store = str(report.get('image_store') or '').strip().lower()
    assert stated_store, f'say which image store your sizes come from (this Docker uses {store!r})'
    assert store != 'unknown', 'docker info did not say which image store this Docker uses; is Docker running?'
    if stated_store != store.lower():
        # Only the course's own reference record was measured on another machine (docs/INFRASTRUCTURE_LAB_
        # VERIFICATION.md); a learner measures on the Docker that runs this test, so a different store is a mistake
        # in the report, not a reason to skip the comparison (Part 9B review).
        recorded = (stated_store, report.get('image_size_mb'), report.get('build_stage_size_mb'))
        if recorded != REFERENCE_RECORD:
            pytest.fail(f'the report says image store {stated_store!r}, but this Docker uses {store!r}: write the '
                        f'store `docker info` reports and the sizes measured with it')
        pytest.skip(f'the report\'s sizes come from the {stated_store} image store and this Docker uses {store}: '
                    f'the sizes cannot be compared (measured here: image {actual:.1f} MB, build stage {stage:.1f} MB)')
    stated = float(report.get('image_size_mb') or 0)
    assert abs(stated - actual) <= max(5.0, actual * 0.05), f'measured {actual:.0f} MB, report says {stated}'
    stated_stage = float(report.get('build_stage_size_mb') or 0)
    assert abs(stated_stage - stage) <= max(5.0, stage * 0.05), f'build stage measured {stage:.0f} MB, report says {stated_stage}'
