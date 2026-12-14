import { defineKnowledge } from '../../define'

/**
 * Part 7E: delivery and cloud concepts. Infrastructure as code, deployment strategies and managed
 * services are in linux-infrastructure.ts; the executable practice is the cloud-platform-lab
 * project (labs 5 and 6). No lesson or lab here uses a real cloud account.
 */
export default defineKnowledge([
  {
    id: 'ci-cd-pipelines',
    title: 'CI/CD pipelines and artifact promotion',
    aliases: ['continuous integration', 'continuous delivery', 'build once', 'promotion by digest', 'pipeline gates', 'GitHub Actions', 'Jenkins', 'flaky tests', 'test quarantine'],
    domain: 'linux-infrastructure',
    summary:
      'A delivery pipeline builds an artifact once, tests that exact artifact, and promotes it through environments by an immutable identifier such as an image digest. Its gates, permissions and pinned dependencies decide what can reach production and who can change it.',
    modules: [{ module: 'infrastructure', subtopic: 'delivery-cloud' }],
    objectives: [
      { id: 'cicd-build-once', level: 2, text: 'Design a pipeline that builds once, tests the built artifact, gates publication on the tests and promotes by digest, and explain what goes wrong when an environment rebuilds.', relevance: 'essential' },
      { id: 'cicd-supply-chain', level: 3, text: 'Review a workflow for least-privilege tokens, pinned third-party actions, script injection and secret exposure, and fix each finding.', relevance: 'expected' },
      { id: 'cicd-gates-rollback', level: 3, text: 'Keep pipeline gates trustworthy and releases reversible: quarantine flaky tests instead of retrying them, serialise deployments per environment, define rollback criteria in advance and keep schema changes compatible.', relevance: 'expected' },
    ],
    prerequisites: ['container-images'],
    related: ['deployment-strategies', 'gitops-reconciliation', 'software-supply-chain'],
    resources: [
      { kind: 'primer', id: 'infrastructure/delivery-cloud' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-delivery-009', objective: 'cicd-build-once', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'infra-delivery-013', objective: 'cicd-build-once', dimensions: ['application', 'troubleshooting', 'communication'] },
      { kind: 'question', id: 'infra-delivery-012', objective: 'cicd-supply-chain', dimensions: ['application', 'troubleshooting'] },
      { kind: 'question', id: 'infra-delivery-014', objective: 'cicd-gates-rollback', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'infra-delivery-008', objective: 'cicd-gates-rollback', dimensions: ['application', 'transfer', 'communication'] },
    ],
    readings: [
      { title: 'Continuous Delivery (Humble, Farley)', kind: 'book', locator: 'Chapter 5, Anatomy of the Deployment Pipeline: only build your binaries once' },
      { title: 'GitHub Docs: Secure use reference', url: 'https://docs.github.com/en/actions/reference/security/secure-use', kind: 'official' },
      { title: 'GitHub Docs: Script injections', url: 'https://docs.github.com/en/actions/concepts/security/script-injections', kind: 'official' },
      { title: 'GitHub Docs: Workflow syntax for GitHub Actions', url: 'https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions', kind: 'official' },
      { title: 'Kubernetes documentation: Images (image digests)', url: 'https://kubernetes.io/docs/concepts/containers/images/', kind: 'official' },
      { title: 'Martin Fowler: Eradicating Non-Determinism in Tests', url: 'https://martinfowler.com/articles/nonDeterminism.html', kind: 'article' },
      { title: 'Jenkins User Documentation: Pipeline Syntax', url: 'https://www.jenkins.io/doc/book/pipeline/syntax/', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'c4209f799daf73c5',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'gitops-reconciliation',
    title: 'GitOps: desired state in Git, applied by a reconciler',
    aliases: ['GitOps', 'Argo CD', 'Flux', 'pull-based deployment', 'drift', 'self-heal', 'environment promotion'],
    domain: 'linux-infrastructure',
    summary:
      'In GitOps the desired state of an environment lives in a Git repository, and an agent in the environment continuously pulls it and reconciles the cluster towards it. Changes are made by commits, so history and rollback are Git operations, and drift is detected and, depending on settings, reverted by the agent.',
    modules: [{ module: 'infrastructure', subtopic: 'delivery-cloud' }],
    objectives: [
      { id: 'gitops-model', level: 2, text: 'Contrast a pipeline that pushes to a cluster with an agent that pulls from Git, in credentials, drift handling, promotion between environments and audit trail.', relevance: 'expected' },
      { id: 'gitops-rollback', level: 3, text: 'Plan a rollback under GitOps, including what reverting a commit can and cannot undo for schemas, data and external side effects.', relevance: 'advanced' },
    ],
    prerequisites: ['ci-cd-pipelines', 'kubernetes-workloads'],
    related: ['infrastructure-as-code', 'deployment-strategies'],
    assessments: [
      { kind: 'question', id: 'infra-delivery-015', objective: 'gitops-model', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'infra-delivery-016', objective: 'gitops-model', dimensions: ['application', 'mechanism'] },
      { kind: 'question', id: 'infra-delivery-017', objective: 'gitops-rollback', dimensions: ['application', 'transfer', 'communication'] },
    ],
    readings: [
      { title: 'OpenGitOps: GitOps principles', url: 'https://opengitops.dev/', kind: 'spec' },
      { title: 'Argo CD documentation: Overview', url: 'https://argo-cd.readthedocs.io/en/stable/', kind: 'official' },
      { title: 'Argo CD documentation: Automated Sync Policy', url: 'https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/', kind: 'official' },
      { title: 'Flux documentation: Core Concepts', url: 'https://fluxcd.io/flux/concepts/', kind: 'official' },
      { title: 'Semantic Versioning 2.0.0', url: 'https://semver.org/', kind: 'spec' },
    ],
    versions: [{ tech: 'Argo CD and Flux', range: 'stable documentation as of 2026-12-14', note: 'Argo CD: automated sync does not prune or self-heal unless enabled. Flux: Kustomizations reconcile on their configured .spec.interval and revert manual edits.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'f0acbecf3f65a972',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'iac-modules-environments',
    title: 'Infrastructure as code in practice: modules, environments and import',
    aliases: ['Terraform module', 'tfvars', 'import block', 'moved block', 'remote state', 'sensitive values in state', 'environment parity', 'terraform show -json'],
    domain: 'linux-infrastructure',
    summary:
      'Real infrastructure code is split into modules with inputs and outputs, applied once per environment with its own variables and its own state. Existing resources are brought under management by import, refactors are recorded with moved blocks, and anything sensitive a resource holds is also in the state.',
    modules: [{ module: 'infrastructure', subtopic: 'delivery-cloud' }],
    objectives: [
      { id: 'iac-modules-envs', level: 2, text: 'Structure a module with inputs, outputs and references between its resources, and apply it to several environments with separate variables and state.', relevance: 'expected' },
      { id: 'iac-import-safety', level: 3, text: 'Bring an existing resource under management with an import, refactor without replacement, and protect the state as a secret because it holds sensitive values.', relevance: 'advanced' },
      { id: 'iac-ci-review', level: 3, text: 'Automate plan review in CI from the JSON plan: block deletions and replacements of stateful resources, and send what a policy cannot judge to a person.', relevance: 'advanced' },
    ],
    prerequisites: ['infrastructure-as-code'],
    related: ['ci-cd-pipelines', 'cloud-identity-access'],
    resources: [
      { kind: 'primer', id: 'infrastructure/delivery-cloud' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-delivery-025', objective: 'iac-modules-envs', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'infra-delivery-026', objective: 'iac-import-safety', dimensions: ['recognition', 'mechanism', 'troubleshooting'] },
      { kind: 'question', id: 'infra-delivery-027', objective: 'iac-import-safety', dimensions: ['application', 'communication'] },
      { kind: 'question', id: 'infra-delivery-028', objective: 'iac-ci-review', dimensions: ['application', 'transfer', 'troubleshooting'] },
    ],
    readings: [
      { title: 'Terraform documentation: Input variables', url: 'https://developer.hashicorp.com/terraform/language/values/variables', kind: 'official' },
      { title: 'Terraform documentation: Output values', url: 'https://developer.hashicorp.com/terraform/language/values/outputs', kind: 'official' },
      { title: 'Terraform documentation: Refactor modules (moved blocks)', url: 'https://developer.hashicorp.com/terraform/language/modules/develop/refactoring', kind: 'official' },
      { title: 'Terraform tutorial: Import Terraform configuration', url: 'https://developer.hashicorp.com/terraform/tutorials/state/state-import', kind: 'official' },
      { title: 'Terraform documentation: Manage sensitive data', url: 'https://developer.hashicorp.com/terraform/language/manage-sensitive-data', kind: 'official' },
      { title: 'Terraform documentation: S3 backend', url: 'https://developer.hashicorp.com/terraform/language/backend/s3', kind: 'official' },
      { title: 'Terraform documentation: JSON output format', url: 'https://developer.hashicorp.com/terraform/internals/json-format', kind: 'official' },
    ],
    versions: [{ tech: 'Terraform', range: '1.x', note: 'moved blocks need 1.1 or later, import blocks 1.5 or later, ephemeral values 1.10 and write-only arguments 1.11.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'c9b280e66183eed2',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'cloud-networking',
    title: 'Cloud networking: virtual networks, subnets, routing and load balancers',
    aliases: ['VPC', 'VNet', 'VPC network', 'subnet', 'route table', 'NAT gateway', 'Cloud NAT', 'security group', 'network ACL', 'firewall rule', 'load balancer', 'cross-zone traffic'],
    domain: 'linux-infrastructure',
    summary:
      'A cloud virtual network is a private address space split into subnets; route tables, internet and NAT gateways decide what can reach what, and stateful security rules filter traffic per instance or interface. Load balancers spread traffic across zones and check backend health; every flow that crosses a zone or leaves the network has a cost.',
    modules: [{ module: 'infrastructure', subtopic: 'delivery-cloud' }],
    objectives: [
      { id: 'cloud-net-layout', level: 2, text: 'Lay out a virtual network for a service with public and private subnets across zones, say which component lets each flow in or out, and estimate what cross-zone and outbound flows cost.', relevance: 'expected' },
      { id: 'cloud-net-diagnose', level: 3, text: 'Diagnose why an instance in a private subnet cannot reach a dependency, from routes, security rules, NAT and name resolution.', relevance: 'advanced' },
      { id: 'cloud-net-providers', level: 2, text: 'Translate a network layout between AWS, Google Cloud and Azure, naming where scopes differ: zonal AWS subnets in a regional VPC, regional subnets in a global Google Cloud network, Azure subnets spanning their region\'s zones.', relevance: 'advanced' },
    ],
    prerequisites: ['ip-addressing-and-routing', 'nat'],
    related: ['network-failure-diagnosis', 'reverse-proxy', 'kubernetes-service-networking'],
    resources: [
      { kind: 'primer', id: 'infrastructure/delivery-cloud' },
    ],
    assessments: [
      { kind: 'question', id: 'infra-delivery-020', objective: 'cloud-net-layout', dimensions: ['application'] },
      { kind: 'question', id: 'infra-delivery-019', objective: 'cloud-net-diagnose', dimensions: ['mechanism', 'troubleshooting'] },
      { kind: 'question', id: 'infra-delivery-024', objective: 'cloud-net-diagnose', dimensions: ['troubleshooting', 'transfer'] },
      { kind: 'question', id: 'infra-delivery-022', objective: 'cloud-net-providers', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'infra-delivery-023', objective: 'cloud-net-providers', dimensions: ['recognition', 'mechanism'] },
    ],
    readings: [
      { title: 'Amazon VPC User Guide: How Amazon VPC works', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/how-it-works.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: Subnets for your VPC', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: Control subnet traffic with network access control lists', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: NAT gateway basics', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html', kind: 'official' },
      { title: 'Google Cloud documentation: VPC networks', url: 'https://docs.cloud.google.com/vpc/docs/vpc', kind: 'official' },
      { title: 'Google Cloud documentation: Cloud NAT overview', url: 'https://docs.cloud.google.com/nat/docs/overview', kind: 'official' },
      { title: 'Microsoft Learn: What is Azure Virtual Network?', url: 'https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-overview', kind: 'official' },
    ],
    versions: [{ tech: 'AWS, Google Cloud and Azure documentation', range: 'read on 2026-12-14', note: 'AWS also offers regional NAT gateways that expand across zones; zonal NAT gateways remain the classic layout.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'be4efe7a83cc9c54',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'cloud-identity-access',
    title: 'Cloud identity and access: principals, roles and workload identity',
    aliases: ['IAM', 'role', 'policy', 'least privilege', 'workload identity', 'OIDC federation', 'short-lived credentials', 'Azure RBAC', 'managed identity', 'service account', 'trust policy'],
    domain: 'linux-infrastructure',
    summary:
      'Cloud APIs authorise each call by a principal and the policies attached to it. Workloads should obtain short-lived credentials from their platform identity (instance roles, workload identity, OIDC federation) instead of carrying long-lived keys.',
    modules: [{ module: 'infrastructure', subtopic: 'delivery-cloud' }],
    objectives: [
      { id: 'iam-least-privilege', level: 2, text: 'Write down the least privilege a service needs, scoped to its resources and actions, and spot an overly broad policy.', relevance: 'expected' },
      { id: 'iam-workload-identity', level: 3, text: 'Replace a long-lived access key with workload identity or OIDC federation, scope the trust to the intended workload, and explain what an attacker who steals each kind of credential can do.', relevance: 'advanced' },
      { id: 'iam-provider-model', level: 2, text: 'Map principals, permission sets and grants between AWS IAM, Google Cloud IAM and Azure RBAC, and name the keyless workload identity each platform provides.', relevance: 'advanced' },
    ],
    prerequisites: ['file-permissions'],
    related: ['kubernetes-access-control', 'managed-service-semantics', 'oauth-and-openid-connect', 'secrets-management'],
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    assessments: [
      { kind: 'question', id: 'infra-delivery-018', objective: 'iam-least-privilege', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'infra-delivery-021', objective: 'iam-workload-identity', dimensions: ['application', 'transfer', 'troubleshooting'] },
      { kind: 'question', id: 'infra-delivery-022', objective: 'iam-provider-model', dimensions: ['recognition'] },
    ],
    readings: [
      { title: 'AWS IAM User Guide: Policies and permissions in AWS Identity and Access Management', url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies.html', kind: 'official' },
      { title: 'AWS IAM User Guide: Security best practices in IAM', url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html', kind: 'official' },
      { title: 'GitHub Docs: Configuring OpenID Connect in Amazon Web Services', url: 'https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services', kind: 'official' },
      { title: 'Google Cloud documentation: IAM overview', url: 'https://docs.cloud.google.com/iam/docs/overview', kind: 'official' },
      { title: 'Google Cloud documentation: Workload Identity Federation', url: 'https://docs.cloud.google.com/iam/docs/workload-identity-federation', kind: 'official' },
      { title: 'Microsoft Learn: What is Azure role-based access control (Azure RBAC)?', url: 'https://learn.microsoft.com/en-us/azure/role-based-access-control/overview', kind: 'official' },
      { title: 'Microsoft Learn: Managed identities for Azure resources', url: 'https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview', kind: 'official' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '7fc327c11cacb572',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
