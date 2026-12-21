"""The lab's safety rules, checked without Docker or a cluster: commands go to a fake runner and are inspected."""
from __future__ import annotations

import json

import pytest

from labkit import cluster, docker, k8s, sh


class Fake:
    def __init__(self, kubeconfig: dict | None = None, namespace_labels: dict | None = None):
        self.calls: list[list[str]] = []
        self.kubeconfig = kubeconfig
        self.namespace_labels = namespace_labels

    def __call__(self, args, stdin, timeout, env):
        args = list(args)
        self.calls.append(args)
        if 'config' in args and 'view' in args:
            return sh.Result(0, json.dumps(self.kubeconfig), '')
        if 'get' in args and 'namespace' in args:
            if self.namespace_labels is None:
                return sh.Result(1, '', 'NotFound')
            return sh.Result(0, json.dumps({'metadata': {'labels': self.namespace_labels}}), '')
        return sh.Result(0, '', '')


def lab_kubeconfig(server: str = 'https://127.0.0.1:41234', contexts: tuple[str, ...] = (cluster.CONTEXT,)) -> dict:
    return {
        'clusters': [{'name': 'kind-sba-lab', 'cluster': {'server': server}}],
        'contexts': [{'name': c, 'context': {'cluster': 'kind-sba-lab', 'user': 'kind-sba-lab'}} for c in contexts],
    }


@pytest.fixture
def lab_state(tmp_path, monkeypatch):
    monkeypatch.setenv('SBA_LAB_TOOLS', str(tmp_path / 'bin'))
    (tmp_path / 'bin').mkdir()
    for name in ('kubectl', 'kind', 'docker'):
        (tmp_path / 'bin' / name).write_text('')
    (tmp_path / 'state').mkdir()
    (tmp_path / 'state' / f'{cluster.CLUSTER}.kubeconfig').write_text('{}')
    yield tmp_path
    sh.set_runner(None)


def test_guard_accepts_only_the_local_lab_context(lab_state):
    sh.set_runner(Fake(lab_kubeconfig()))
    assert cluster.guard().name == 'sba-lab.kubeconfig'


@pytest.mark.parametrize('server', ['https://10.0.0.5:6443', 'https://my-cluster.eks.amazonaws.com',
                                    'https://34.1.2.3'])
def test_guard_refuses_a_remote_api_server(lab_state, server):
    sh.set_runner(Fake(lab_kubeconfig(server=server)))
    with pytest.raises(cluster.UnsafeTarget):
        cluster.guard()


def test_guard_refuses_a_kubeconfig_with_other_contexts(lab_state):
    sh.set_runner(Fake(lab_kubeconfig(contexts=(cluster.CONTEXT, 'production'))))
    with pytest.raises(cluster.UnsafeTarget):
        cluster.guard()


def test_kubectl_always_names_the_lab_kubeconfig_and_context(lab_state):
    fake = Fake(lab_kubeconfig())
    sh.set_runner(fake)
    cluster.kubectl('get', 'pods', '-n', 'sba-x')
    call = fake.calls[-1]
    assert call[call.index('--context') + 1] == cluster.CONTEXT
    assert call[call.index('--kubeconfig') + 1].endswith('sba-lab.kubeconfig')


@pytest.mark.parametrize('name', ['default', 'kube-system', 'production', 'sba', 'sba-UPPER', 'prod-sba-x'])
def test_only_sba_namespaces_can_be_deleted(lab_state, name):
    sh.set_runner(Fake(lab_kubeconfig(), {'academy.lab': 'x'}))
    with pytest.raises(ValueError):
        k8s.delete_namespace(name)


def test_an_unlabelled_sba_namespace_is_not_deleted(lab_state):
    fake = Fake(lab_kubeconfig(), {'team': 'someone-else'})
    sh.set_runner(fake)
    with pytest.raises(ValueError):
        k8s.delete_namespace('sba-not-ours')
    assert not any('delete' in c for c in fake.calls)


def test_a_labelled_lab_namespace_is_deleted_by_exact_name(lab_state):
    fake = Fake(lab_kubeconfig(), {'academy.lab': 'k8s'})
    sh.set_runner(fake)
    k8s.delete_namespace('sba-k8s')
    delete = [c for c in fake.calls if 'delete' in c][-1]
    assert 'sba-k8s' in delete and '--all' not in delete and '-l' not in delete



class FakeClusterObjects(Fake):
    """Answers a label-selected list of cluster roles or bindings with the given names, as the API server would if
    they all carried the label: the function must still refuse names outside the lab's sba- prefix."""
    def __init__(self, names):
        super().__init__(lab_kubeconfig())
        self.names = names

    def __call__(self, args, stdin, timeout, env):
        if 'get' in args and any(k in args for k in ('clusterrolebindings', 'clusterroles')):
            self.calls.append(list(args))
            items = [{'metadata': {'name': n}} for n in self.names]
            return sh.Result(0, json.dumps({'items': items}), '')
        return super().__call__(args, stdin, timeout, env)


def test_cluster_wide_objects_are_deleted_by_label_and_exact_sba_name(lab_state):
    fake = FakeClusterObjects(['sba-troubleshooting-reporter', 'cluster-admin', 'system:node'])
    sh.set_runner(fake)
    done = k8s.delete_cluster_objects('kubernetes-troubleshooting')
    lists = [c for c in fake.calls if 'get' in c and ('clusterroles' in c or 'clusterrolebindings' in c)]
    assert lists and all(c[c.index('-l') + 1] == 'academy.lab=kubernetes-troubleshooting' for c in lists)
    deletes = [c for c in fake.calls if 'delete' in c]
    assert len(deletes) == 2 and all('sba-troubleshooting-reporter' in c for c in deletes)
    assert not any('--all' in c or '-l' in c for c in deletes)
    assert done == ['clusterrolebinding sba-troubleshooting-reporter', 'clusterrole sba-troubleshooting-reporter']

def test_cluster_down_deletes_only_the_lab_cluster(lab_state):
    fake = Fake(lab_kubeconfig())
    fake_exists = sh.Result(0, 'sba-lab\nsomeone-elses-cluster\n', '')

    def runner(args, stdin, timeout, env):
        if list(args)[1:3] == ['get', 'clusters']:
            fake.calls.append(list(args))
            return fake_exists
        return fake(args, stdin, timeout, env)

    sh.set_runner(runner)
    cluster.down()
    deletes = [c for c in fake.calls if 'delete' in c]
    assert len(deletes) == 1 and deletes[0][deletes[0].index('--name') + 1] == 'sba-lab'


@pytest.mark.parametrize('project', ['app', 'audiobookshelf', 'sba', 'SBA-x', 'sba-x y'])
def test_compose_projects_must_be_lab_owned(project):
    with pytest.raises(ValueError):
        docker.Compose(project, 'compose.yaml')


class FakeDocker:
    """A scripted Docker CLI: containers with labels and mounts, volumes with labels, and chosen failures."""

    def __init__(self, containers=(), volumes=None, *, down_code=0, ls_code=0, rm_fail=(), inspect_fail=()):
        self.calls: list[list[str]] = []
        self.containers = list(containers)
        self.volumes = dict(volumes or {})            # name -> labels
        self.down_code, self.ls_code = down_code, ls_code
        self.rm_fail, self.inspect_fail = set(rm_fail), set(inspect_fail)

    def __call__(self, args, stdin, timeout, env):
        a = list(args)[1:]
        self.calls.append(a)
        if a[:1] == ['ps']:
            return sh.Result(0, '\n'.join(c['Id'] for c in self.containers), '')
        if a[:2] == ['container', 'inspect']:
            return sh.Result(0, json.dumps([c for c in self.containers if c['Id'] in a[2:]]), '')
        if a[:1] == ['compose'] and 'down' in a:
            if self.down_code == 0:
                self.containers = []
            return sh.Result(self.down_code, '', 'compose failed' if self.down_code else '')
        if a[:2] == ['volume', 'inspect']:
            name = a[-1]
            if name in self.inspect_fail:
                return sh.Result(1, '', 'permission denied')
            if name not in self.volumes:
                return sh.Result(1, '', f'Error response from daemon: get {name}: no such volume')
            return sh.Result(0, json.dumps(self.volumes[name]), '')
        if a[:2] == ['volume', 'rm']:
            if a[2] in self.rm_fail:
                return sh.Result(1, '', 'volume is in use')
            self.volumes.pop(a[2], None)
            return sh.Result(0, a[2], '')
        if a[:2] == ['volume', 'ls']:
            if self.ls_code:
                return sh.Result(self.ls_code, '', 'daemon unavailable')
            wanted = a[a.index('--filter') + 1].split('=', 1)[1].split('=', 1)[1]
            return sh.Result(0, '\n'.join(v for v, l in self.volumes.items()
                                           if (l or {}).get(docker.PROJECT_LABEL) == wanted), '')
        return sh.Result(0, '', '')

    def removed(self) -> list[str]:
        return [c[2] for c in self.calls if c[:2] == ['volume', 'rm']]

    def compose_calls(self) -> list[list[str]]:
        return [c for c in self.calls if c[:1] == ['compose']]


def lab_container(cid, project='sba-containers', workdir=None, volumes=()):
    workdir = str(sh.ROOT / 'labs' / '02-containers') if workdir is None else workdir
    return {'Id': cid, 'Name': f'/{project}-{cid}',
            'Config': {'Labels': {docker.PROJECT_LABEL: project, docker.WORKING_DIR_LABEL: workdir}},
            'Mounts': [{'Type': 'volume', 'Name': v} for v in volumes] + [{'Type': 'bind', 'Source': '/tmp'}]}


FORBIDDEN = ('prune', 'system', '--rmi', '--volumes', '-v')


def assert_no_broad_cleanup(fake: FakeDocker) -> None:
    for call in fake.calls:
        assert not any(word in call for word in FORBIDDEN), call
        if call[:1] == ['compose']:
            assert call[1:3] == ['-p', 'sba-containers'], call


PROJECT_VOLUMES = {'sba-containers_pgdata': {docker.PROJECT_LABEL: 'sba-containers'}, 'a3f9anonymous': None}


def test_compose_down_runs_one_down_scoped_to_its_project(lab_state):
    fake = FakeDocker([lab_container('c1', volumes=['sba-containers_pgdata', 'a3f9anonymous'])],
                      dict(PROJECT_VOLUMES))
    sh.set_runner(fake)
    docker.Compose('sba-containers', 'compose.yaml').down(volumes=True)
    downs = [c for c in fake.compose_calls() if 'down' in c]
    assert downs == [['compose', '-p', 'sba-containers', '-f', 'compose.yaml', 'down', '--remove-orphans',
                      '--timeout', '20']]
    # Ownership was checked by the exact project label before Compose ran.
    first = fake.calls.index(downs[0])
    assert ['ps', '--all', '--quiet', '--no-trunc', '--filter',
            f'{"label"}={docker.PROJECT_LABEL}=sba-containers'] in fake.calls[:first]
    assert_no_broad_cleanup(fake)


def test_compose_down_removes_exactly_the_volumes_its_containers_mounted(lab_state):
    volumes = dict(PROJECT_VOLUMES)
    volumes['audiobookshelf_config'] = {docker.PROJECT_LABEL: 'audiobookshelf'}     # the owner's own workload
    volumes['sba-containers_stray'] = {docker.PROJECT_LABEL: 'sba-containers'}      # labelled, never mounted here
    volumes['unlabelled'] = None
    fake = FakeDocker([lab_container('c1', volumes=['sba-containers_pgdata', 'a3f9anonymous'])], volumes)
    sh.set_runner(fake)
    compose = docker.Compose('sba-containers', 'compose.yaml')
    compose.down(volumes=True)
    assert sorted(fake.removed()) == ['a3f9anonymous', 'sba-containers_pgdata']
    assert set(fake.volumes) == {'audiobookshelf_config', 'sba-containers_stray', 'unlabelled'}
    assert compose.left_behind == ['sba-containers_stray (labelled sba-containers but not recorded by this lab)']
    assert not (sh.state_dir() / 'compose' / 'sba-containers.volumes.json').exists()
    assert_no_broad_cleanup(fake)


def test_a_volume_orphaned_by_recreation_is_still_removed(lab_state):
    """A database without a named volume leaves an anonymous one when its container is recreated."""
    fake = FakeDocker([lab_container('c1', volumes=['a3f9anonymous'])], {'a3f9anonymous': None})
    sh.set_runner(fake)
    compose = docker.Compose('sba-containers', 'compose.yaml')
    compose('down', '--timeout', '20')                  # a test recreating the stack: the volume is orphaned
    assert fake.containers == [] and 'a3f9anonymous' in fake.volumes
    compose.down(volumes=True)
    assert fake.removed() == ['a3f9anonymous']


def test_compose_down_without_volumes_removes_none(lab_state):
    fake = FakeDocker([lab_container('c1', volumes=['sba-containers_pgdata'])], dict(PROJECT_VOLUMES))
    sh.set_runner(fake)
    docker.Compose('sba-containers', 'compose.yaml').down()
    assert fake.removed() == []
    assert not any(c[:2] == ['volume', 'ls'] for c in fake.calls)


def test_compose_down_with_nothing_to_remove(lab_state):
    fake = FakeDocker([], {'audiobookshelf_config': {docker.PROJECT_LABEL: 'audiobookshelf'}})
    sh.set_runner(fake)
    compose = docker.Compose('sba-containers', 'compose.yaml')
    compose.down(volumes=True)
    assert fake.removed() == [] and compose.left_behind == []
    assert_no_broad_cleanup(fake)


@pytest.mark.parametrize('workdir', ['/srv/other-app', 'D:\\work\\other-app', ''])
def test_a_same_named_project_from_elsewhere_is_refused(lab_state, workdir):
    fake = FakeDocker([lab_container('c1', workdir=workdir, volumes=['sba-containers_pgdata'])],
                      dict(PROJECT_VOLUMES))
    sh.set_runner(fake)
    compose = docker.Compose('sba-containers', 'compose.yaml')
    for action in (lambda: compose.down(volumes=True), lambda: compose.up(build=True), lambda: compose('stop')):
        with pytest.raises(docker.ForeignProject):
            action()
    assert fake.compose_calls() == [] and fake.removed() == []
    assert not (sh.state_dir() / 'compose' / 'sba-containers.volumes.json').exists()


def test_a_failed_compose_down_removes_no_volume(lab_state):
    fake = FakeDocker([lab_container('c1', volumes=['sba-containers_pgdata'])], dict(PROJECT_VOLUMES),
                      down_code=1)
    sh.set_runner(fake)
    with pytest.raises(docker.CleanupError, match='no volume was removed'):
        docker.Compose('sba-containers', 'compose.yaml').down(volumes=True)
    assert fake.removed() == []
    # The mount stays recorded, so a later run can finish the cleanup.
    ledger = json.loads((sh.state_dir() / 'compose' / 'sba-containers.volumes.json').read_text())
    assert ledger == ['sba-containers_pgdata']


def test_a_failed_volume_removal_is_reported_and_kept_for_a_retry(lab_state):
    fake = FakeDocker([lab_container('c1', volumes=['sba-containers_pgdata', 'a3f9anonymous'])],
                      dict(PROJECT_VOLUMES), rm_fail={'sba-containers_pgdata'})
    sh.set_runner(fake)
    compose = docker.Compose('sba-containers', 'compose.yaml')
    with pytest.raises(docker.CleanupError, match='sba-containers_pgdata'):
        compose.down(volumes=True)
    assert 'a3f9anonymous' not in fake.volumes
    ledger = json.loads((sh.state_dir() / 'compose' / 'sba-containers.volumes.json').read_text())
    assert ledger == ['sba-containers_pgdata']
    fake.rm_fail.clear()
    compose.down(volumes=True)
    assert 'sba-containers_pgdata' not in fake.volumes


@pytest.mark.parametrize('failure', ['ls', 'inspect'])
def test_a_failed_discovery_is_an_error_not_a_silent_success(lab_state, failure):
    fake = FakeDocker([lab_container('c1', volumes=['sba-containers_pgdata'])], dict(PROJECT_VOLUMES),
                      ls_code=1 if failure == 'ls' else 0,
                      inspect_fail={'sba-containers_pgdata'} if failure == 'inspect' else set())
    sh.set_runner(fake)
    with pytest.raises(docker.CleanupError):
        docker.Compose('sba-containers', 'compose.yaml').down(volumes=True)
    if failure == 'inspect':
        assert fake.removed() == []


def test_a_recorded_volume_relabelled_for_another_project_is_not_removed(lab_state):
    fake = FakeDocker([lab_container('c1', volumes=['shared'])], {'shared': {docker.PROJECT_LABEL: 'sba-containers'}})
    sh.set_runner(fake)
    compose = docker.Compose('sba-containers', 'compose.yaml')
    compose('stop')                                      # records the mount
    fake.volumes['shared'] = {docker.PROJECT_LABEL: 'someone-else'}
    compose.down(volumes=True)
    assert fake.removed() == []
    assert compose.left_behind == ['shared (now labelled for project someone-else)']


@pytest.mark.parametrize('tag', ['postgres:17', 'audiobookshelf:latest', 'sba-lab/ferry', 'library/sba-lab:1'])
def test_only_lab_images_are_removed(tag):
    with pytest.raises(ValueError):
        docker.remove_image(tag)


def test_no_lab_code_uses_broad_cleanup_commands():
    forbidden = ('system prune', "'prune'", 'volume prune', 'image prune', "'--all-namespaces'", 'delete all',
                 'docker.sock', 'privileged: true')
    scanned = 0
    for path in sh.ROOT.rglob('*'):
        if path.suffix not in ('.py', '.yaml', '.yml', '.tf') or 'test_lab_safety' in path.name:
            continue
        # The lab's own files only: not installed dependencies (.deps, .venv), tools, caches or reports.
        parts = path.relative_to(sh.ROOT).parts[:-1]
        if any(p.startswith('.') or p in ('__pycache__', 'node_modules', 'venv', 'reports') for p in parts):
            continue
        scanned += 1
        text = path.read_text(encoding='utf-8')
        for f in forbidden:
            assert f not in text, f'{path.relative_to(sh.ROOT)} contains {f!r}'
    assert scanned > 20, f'only {scanned} lab files were scanned'


# Part 9B (P9B.11 A): image builds retry only a registry rate limit, a bounded number of times.

class Builds:
    """A fake runner whose ``docker build`` answers the given results in order."""

    def __init__(self, *results: sh.Result):
        self.results = list(results)
        self.builds = 0

    def __call__(self, args, stdin, timeout, env):
        if 'build' in args:
            self.builds += 1
            return self.results.pop(0)
        return sh.Result(0, '', '')


MAVEN_429 = ('[ERROR] Failed to read artifact descriptor: The following artifacts could not be resolved: '
             'org.springframework.boot:spring-boot-starter-parent:pom:3.5.6: Could not transfer artifact from/to '
             'central: status code: 429, reason phrase: Too Many Requests (429)')


def test_a_rate_limited_build_is_retried_and_then_succeeds(lab_state):
    runner = Builds(sh.Result(1, '', MAVEN_429), sh.Result(0, 'built', ''))
    sh.set_runner(runner)
    waits: list[float] = []
    with pytest.warns(RuntimeWarning, match='rate-limited'):
        r = docker.build('-t', 'sba-lab/x:1', '.', waits=(60, 180), sleep=waits.append)
    assert r.ok and runner.builds == 2 and waits == [60]


def test_a_rate_limited_build_gives_up_after_the_last_wait(lab_state):
    runner = Builds(*(sh.Result(1, '', MAVEN_429) for _ in range(3)))
    sh.set_runner(runner)
    waits: list[float] = []
    with pytest.warns(RuntimeWarning):
        r = docker.build('-t', 'sba-lab/x:1', '.', waits=(60, 180), sleep=waits.append)
    assert not r.ok and runner.builds == 3 and waits == [60, 180]
    assert 'status code: 429' in r.text


def test_a_429_that_maven_got_past_does_not_make_a_later_error_a_rate_limit(lab_state):
    # Maven retried the 429 itself and went on; the build then failed on a compile error at the end.
    output = '\n'.join([MAVEN_429, *(f'[INFO] Downloaded artifact {i}' for i in range(100)),
                        '[ERROR] COMPILATION ERROR : Main.java:[3,1] class, interface, enum, or record expected'])
    runner = Builds(sh.Result(1, '', output))
    sh.set_runner(runner)
    waits: list[float] = []
    r = docker.build('-t', 'sba-lab/x:1', '.', sleep=waits.append)
    assert not r.ok and runner.builds == 1 and waits == []


@pytest.mark.parametrize('output', [
    '[ERROR] COMPILATION ERROR : Main.java:[3,1] class, interface, enum, or record expected',
    'ERROR: failed to solve: failed to compute cache key: "/pom.xml" not found',
    'sha256:4291a9c2 exporting layers',
])
def test_any_other_build_failure_is_returned_at_once(lab_state, output):
    runner = Builds(sh.Result(1, '', output))
    sh.set_runner(runner)
    waits: list[float] = []
    r = docker.build('-t', 'sba-lab/x:1', '.', sleep=waits.append)
    assert not r.ok and runner.builds == 1 and waits == []


# Part 9B (P9B.11 C): a probe Pod that does not finish is described before it is deleted.

def test_a_probe_pod_that_times_out_reports_its_state(lab_state, monkeypatch):
    pod = {'status': {'phase': 'Pending', 'containerStatuses': [
        {'name': 'probe', 'state': {'waiting': {'reason': 'ImagePullBackOff', 'message': 'Back-off pulling image'}}}],
        'conditions': [{'type': 'Ready', 'status': 'False', 'reason': 'ContainersNotReady'}]}}
    pod['metadata'] = {'name': 'sba-probe', 'uid': 'uid-now'}
    events = {'items': [
        {'type': 'Warning', 'reason': 'Failed', 'message': 'Failed to pull image',
         'involvedObject': {'name': 'sba-probe', 'uid': 'uid-now'}},
        {'type': 'Normal', 'reason': 'Scheduled', 'message': 'other pod', 'involvedObject': {'name': 'someone-else'}},
        # An earlier probe Pod of the same name (Part 9B review): its events are not this Pod's.
        {'type': 'Normal', 'reason': 'Completed', 'message': 'earlier probe', 'involvedObject': {'name': 'sba-probe', 'uid': 'uid-old'}}]}

    def runner(args, stdin, timeout, env):
        args = list(args)
        if 'config' in args and 'view' in args:
            return sh.Result(0, json.dumps(lab_kubeconfig()), '')
        if 'get' in args and 'namespace' in args:
            return sh.Result(0, json.dumps({'metadata': {'labels': {'app.kubernetes.io/part-of': 'sba-lab'}}}), '')
        if 'get' in args and 'pod' in args:
            return sh.Result(0, json.dumps(pod), '')
        if 'get' in args and 'events' in args:
            return sh.Result(0, json.dumps(events), '')
        if 'logs' in args:
            return sh.Result(1, '', 'container "probe" is waiting to start')
        return sh.Result(0, '', '')

    sh.set_runner(runner)
    monkeypatch.setattr(k8s.time, 'sleep', lambda s: None)
    with pytest.raises(TimeoutError) as raised:
        k8s.probe_pod('sba-test', ['true'], image='curl', timeout_s=0)
    text = str(raised.value)
    assert 'phase: Pending' in text and 'ImagePullBackOff' in text
    assert 'event Warning Failed: Failed to pull image' in text and 'other pod' not in text
    assert 'earlier probe' not in text
    assert 'ContainersNotReady' in text


def test_a_failing_log_read_does_not_replace_the_timeout(lab_state, monkeypatch):
    def kubectl(*args, **kwargs):
        if 'logs' in args:
            raise RuntimeError('cluster guard refused')
        return sh.Result(0, '{}', '')
    monkeypatch.setattr(k8s.cluster, 'kubectl', kubectl)
    monkeypatch.setattr(k8s, 'events', lambda ns: [])
    text = k8s.probe_diagnostics('sba-test', 'sba-probe')
    assert 'log unavailable: RuntimeError' in text


# Part 9B (P9B.11 D): lab 2 compares sizes only within one image store. The containerd store's marker is the one
# docs.docker.com/engine/storage/containerd/ shows: `[[driver-type io.containerd.snapshotter.v1]]`.

@pytest.mark.parametrize('status, driver, expected', [
    ('[["driver-type","io.containerd.snapshotter.v1"]]', 'overlayfs', 'containerd'),
    ('[["Backing Filesystem","extfs"],["Supports d_type","true"]]', 'overlay2', 'overlay2'),
])
def test_the_image_store_is_read_from_docker_info(lab_state, status, driver, expected):
    def runner(args, stdin, timeout, env):
        args = list(args)
        if 'info' in args:
            return sh.Result(0, status if 'json .DriverStatus' in ' '.join(args) else driver, '')
        return sh.Result(0, '', '')
    sh.set_runner(runner)
    assert docker.image_store() == expected
