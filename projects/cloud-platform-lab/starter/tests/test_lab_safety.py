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


def test_compose_down_is_scoped_to_its_project(lab_state):
    fake = Fake()
    sh.set_runner(fake)
    docker.Compose('sba-containers', 'compose.yaml').down(volumes=True)
    call = fake.calls[-1]
    assert call[call.index('-p') + 1] == 'sba-containers'
    assert 'prune' not in call and '--all' not in call and '--rmi' not in call


@pytest.mark.parametrize('tag', ['postgres:17', 'audiobookshelf:latest', 'sba-lab/ferry', 'library/sba-lab:1'])
def test_only_lab_images_are_removed(tag):
    with pytest.raises(ValueError):
        docker.remove_image(tag)


def test_no_lab_code_uses_broad_cleanup_commands():
    forbidden = ('system prune', "'prune'", 'volume prune', 'image prune', "'--all-namespaces'", 'delete all',
                 'docker.sock', 'privileged: true')
    for path in sh.ROOT.rglob('*'):
        if path.suffix not in ('.py', '.yaml', '.yml', '.tf') or 'test_lab_safety' in path.name:
            continue
        text = path.read_text(encoding='utf-8')
        for f in forbidden:
            assert f not in text, f'{path.relative_to(sh.ROOT)} contains {f!r}'
