"""Lab 6 checks: the Terraform configuration is planned, applied, drifted, reviewed and locked against the lab's kind
cluster only. Each environment gets its own working copy and its own local state in a temporary directory.

No cloud provider, account or credential is involved: the only provider is hashicorp/kubernetes, pointed at the lab
cluster's own kubeconfig, and the configuration itself refuses any other context.
"""
from __future__ import annotations

import json
import os
import secrets
import shutil
import subprocess
import tempfile
import threading
import time
from pathlib import Path

import pytest
import yaml

from labkit import cluster, k8s, sh

LAB = Path(__file__).resolve().parent
INFRA = LAB / 'infra'
LABEL = 'terraform'
ENVS = {'dev': 1, 'staging': 2}
MESSAGES = {'dev': 'orders: dev', 'staging': 'orders: staging'}
PASSWORD = 'synthetic-' + secrets.token_hex(12)
CURL = 'curlimages/curl:8.17.0@sha256:935d9100e9ba842cdb060de42472c7ca90cfe9a7c96e4dacb55e79e560b3ff40'
WEB = 'module.web.'


def tf_env() -> dict[str, str]:
    cache = sh.state_dir() / 'terraform-plugins'
    cache.mkdir(parents=True, exist_ok=True)
    return {**os.environ, 'TF_IN_AUTOMATION': '1', 'TF_INPUT': '0', 'CHECKPOINT_DISABLE': '1',
            'TF_PLUGIN_CACHE_DIR': str(cache), 'TF_VAR_kubeconfig': str(cluster.kubeconfig()),
            'TF_VAR_db_password': PASSWORD, 'NO_COLOR': '1'}


def tf(workdir: Path, *args: str, timeout: float = 600) -> sh.Result:
    return sh.run([sh.tool('terraform'), f'-chdir={workdir}', *args], check=False, timeout=timeout, env=tf_env())


def plan_json(workdir: Path, *var_files: str) -> dict:
    plan = workdir / 'review.tfplan'
    r = tf(workdir, 'plan', '-input=false', '-no-color', '-out', str(plan), *[f'-var-file={v}' for v in var_files])
    assert r.ok, r.text[-4000:]
    shown = tf(workdir, 'show', '-json', str(plan))
    plan.unlink(missing_ok=True)
    assert shown.ok, shown.text[-2000:]
    return json.loads(shown.out)


def changes(plan: dict) -> dict[str, dict]:
    return {c['address']: c for c in plan.get('resource_changes', [])}


def classify(change: dict) -> str:
    actions = change['change']['actions']
    if 'delete' in actions and 'create' in actions:
        return 'replaced'
    return {'create': 'created', 'delete': 'destroyed', 'update': 'updated_in_place', 'no-op': 'unchanged',
            'read': 'unchanged'}[actions[0]]


@pytest.fixture(scope='module')
def workdirs():
    cluster.up()
    kubeconfig = cluster.guard()
    root = Path(tempfile.mkdtemp(prefix='sba-terraform-'))
    dirs = {}
    try:
        for env in ENVS:
            ns = f'sba-terraform-{env}'
            k8s.delete_namespace(ns)
            # Created by hand before Terraform managed the environment; the configuration must adopt it.
            cluster.kubectl('apply', '-f', '-', stdin=json.dumps({
                'apiVersion': 'v1', 'kind': 'Namespace',
                'metadata': {'name': ns, 'labels': {k8s.LABEL: LABEL, 'environment': env}}}))
            d = root / env
            shutil.copytree(INFRA, d, ignore=shutil.ignore_patterns('.terraform', '*.tfstate*', '*.tfplan'))
            r = tf(d, 'init', '-input=false', '-no-color', '-lockfile=readonly')
            assert r.ok, f'terraform init failed (the provider is downloaded once, then cached):\n{r.text[-3000:]}'
            dirs[env] = d
        assert kubeconfig == cluster.kubeconfig()
        yield dirs
    finally:
        for env in ENVS:
            k8s.delete_namespace(f'sba-terraform-{env}', wait=False)
        shutil.rmtree(root, ignore_errors=True)


def test_formatting_and_validation(workdirs):
    r = sh.run([sh.tool('terraform'), f'-chdir={INFRA}', 'fmt', '-check', '-recursive', '-diff'], check=False)
    assert r.ok, f'terraform fmt would change these files:\n{r.text}'
    v = tf(workdirs['dev'], 'validate', '-no-color')
    assert v.ok, v.text


def test_the_configuration_refuses_another_cluster(workdirs):
    r = tf(workdirs['dev'], 'plan', '-input=false', '-no-color', '-var-file=envs/dev.tfvars',
           '-var', 'kube_context=docker-desktop')
    assert not r.ok and 'only ever targets the kind-sba-lab context' in r.text, \
        f'a plan against another context must be refused by validation, before the provider connects:\n{r.text[-1500:]}'


def test_each_environment_plans_from_its_own_variables(workdirs):
    for env, replicas in ENVS.items():
        plan = plan_json(workdirs[env], f'envs/{env}.tfvars')
        c = changes(plan)
        ns = c.get(f'{WEB}kubernetes_namespace_v1.this')
        assert ns and ns['change'].get('importing'), f'{env}: the existing namespace must be imported, not created'
        assert classify(ns) in ('unchanged', 'updated_in_place'), f'{env}: importing must not replace the namespace'
        dep = c[f'{WEB}kubernetes_deployment_v1.web']['change']['after']
        assert dep['spec'][0]['replicas'] == str(replicas) or dep['spec'][0]['replicas'] == replicas, \
            f'{env}: {dep["spec"][0]["replicas"]} replicas planned, the environment asks for {replicas}'
        assert dep['metadata'][0]['namespace'] == f'sba-terraform-{env}'


def test_resources_reference_the_namespace(workdirs):
    plan = plan_json(workdirs['dev'], 'envs/dev.tfvars')
    resources = plan['configuration']['root_module']['module_calls']['web']['module']['resources']
    for res in resources:
        if res['type'] == 'kubernetes_namespace_v1':
            continue
        refs = res['expressions']['metadata'][0].get('namespace', {}).get('references', [])
        assert any(r.startswith('kubernetes_namespace_v1.') for r in refs), \
            f'{res["address"]}: its namespace is a string, not a reference to the namespace resource, so Terraform ' \
            'may create it before the namespace exists (and destroy the namespace before it)'


def test_apply_serves_the_configured_page(workdirs):
    d = workdirs['dev']
    r = tf(d, 'apply', '-input=false', '-no-color', '-auto-approve', '-var-file=envs/dev.tfvars', timeout=900)
    assert r.ok, r.text[-4000:]
    out = json.loads(tf(d, 'output', '-json').out)
    url = out['service_url']['value']
    page = k8s.probe_pod('sba-terraform-dev', ['curl', '-fsS', '--max-time', '5', url], image=CURL)
    assert page.out.strip() == MESSAGES['dev'], f'{url} answered {page.text[-500:]!r}'


def test_drift_is_detected_and_reconciled(workdirs):
    d = workdirs['dev']
    cluster.kubectl('scale', 'deployment/orders-web', '-n', 'sba-terraform-dev', '--replicas=3')
    r = tf(d, 'plan', '-input=false', '-no-color', '-detailed-exitcode', '-var-file=envs/dev.tfvars')
    assert r.code == 2, f'a hand-made change to the replicas must show as a planned change (exit 2), got {r.code}'
    assert 'orders-web' in r.out and 'replicas' in r.out
    a = tf(d, 'apply', '-input=false', '-no-color', '-auto-approve', '-var-file=envs/dev.tfvars', timeout=600)
    assert a.ok, a.text[-3000:]
    replicas = k8s.get('deployment', 'sba-terraform-dev', 'orders-web')['spec']['replicas']
    assert replicas == ENVS['dev'], f'after apply the Deployment has {replicas} replicas'


def test_prevent_destroy_blocks_replacing_the_volume(workdirs):
    r = tf(workdirs['dev'], 'plan', '-input=false', '-no-color', '-var-file=envs/dev.tfvars',
           '-var-file=changes/move-volume.tfvars')
    assert not r.ok and 'cannot be destroyed' in r.text and 'kubernetes_persistent_volume_claim_v1' in r.text, \
        f'renaming the claim replaces it and deletes its data; the plan must be refused:\n{r.text[-2000:]}'


def test_the_plan_review_matches_the_plan(workdirs):
    review = yaml.safe_load((LAB / 'plan-review.yaml').read_text(encoding='utf-8')) or {}
    plan = plan_json(workdirs['dev'], 'envs/dev.tfvars', 'changes/rename-service.tfvars')
    actual: dict[str, set[str]] = {}
    for address, change in changes(plan).items():
        actual.setdefault(classify(change), set()).add(address)
    for kind in ('replaced', 'updated_in_place', 'created', 'destroyed'):
        claimed = set(review.get(kind) or [])
        assert claimed == actual.get(kind, set()), \
            f'{kind}: you listed {sorted(claimed)}, the plan has {sorted(actual.get(kind, set()))}'
    impact = str(review.get('replacement_impact') or '')
    assert len(impact.split()) >= 10, 'say what the replacement does to clients while it happens (10 words or more)'


def test_a_sensitive_variable_is_masked_but_stored_in_state(workdirs):
    d = workdirs['dev']
    r = tf(d, 'plan', '-input=false', '-no-color', '-var-file=envs/dev.tfvars', '-var', 'message=orders: dev v2')
    assert r.ok and PASSWORD not in r.text, 'the password appeared in plan output'
    state = tf(d, 'state', 'pull')
    assert PASSWORD in state.out, 'expected the provider to keep the Secret\'s data in the state'
    review = yaml.safe_load((LAB / 'plan-review.yaml').read_text(encoding='utf-8')) or {}
    assert review.get('secret_in_state') is True, 'is the password in the state file? Look (terraform state pull).'
    assert len(str(review.get('state_protection') or '').split()) >= 10, \
        'say how you would protect a state file that holds secrets (10 words or more)'


def test_the_state_lock_stops_a_second_writer(workdirs):
    d = workdirs['dev']
    env = {**tf_env(), 'TF_INPUT': '1'}
    # An apply waiting for its approval holds the state lock.
    first = subprocess.Popen([sh.tool('terraform'), f'-chdir={d}', 'apply', '-no-color', '-var-file=envs/dev.tfvars',
                              '-var', 'message=orders: dev, held'], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace', env=env)
    seen: list[str] = []
    ready = threading.Event()

    def read() -> None:
        # The prompt 'Enter a value: ' ends without a newline, so read characters, not lines.
        while True:
            ch = first.stdout.read(1)
            if not ch:
                break
            seen.append(ch)
            if ch == ':' and ''.join(seen[-14:]).endswith('Enter a value:'):
                ready.set()
        ready.set()

    threading.Thread(target=read, daemon=True).start()
    try:
        assert ready.wait(300) and first.poll() is None, f'the first apply did not wait for approval:\n{"".join(seen)}'
        second = tf(d, 'plan', '-input=false', '-no-color', '-lock-timeout=3s', '-var-file=envs/dev.tfvars')
        assert not second.ok and 'state lock' in second.text.lower(), \
            f'a second writer must fail to acquire the state lock:\n{second.text[-1500:]}'
    finally:
        if first.poll() is None:
            first.stdin.write('no\n')
            first.stdin.flush()
            try:
                first.wait(60)
            except subprocess.TimeoutExpired:
                first.kill()
        time.sleep(1)
    again = tf(d, 'plan', '-input=false', '-no-color', '-lock-timeout=30s', '-var-file=envs/dev.tfvars')
    assert again.ok, f'the lock must be released once the first run ends:\n{again.text[-1500:]}'
