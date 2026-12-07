import { code, defineQuestions } from '@/content/define'

export default defineQuestions('infrastructure', 'delivery-cloud', [
  {
    id: 'infra-delivery-004',
    tags: ['availability-zones', 'regions', 'failure-domains', 'high-availability', 'backups'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'What a multi-zone database setup protects against',
    prompt:
      'An online shop runs in one cloud region. Its managed PostgreSQL has a primary in zone A and a **synchronous** standby in zone B of the same region, with automatic failover. Application instances run in zones A and B behind a regional load balancer.\n\nAgainst which event does this database setup protect the shop?',
    options: [
      {
        id: 'zone',
        text: 'A power or network failure that takes all of zone A offline: the standby already has every committed transaction and is promoted.',
        rationale:
          'Correct. Zones in a region are separate failure domains with independent power, cooling and networking. Synchronous replication means a commit is acknowledged only once the standby has it, so failover loses no committed data.',
      },
      {
        id: 'drop',
        text: 'A migration that drops a column by mistake: the shop can fail over to the standby, which still has the data from before the change.',
        rationale:
          'Replication copies every change, including the mistaken one, within milliseconds. The standby drops the column too. Recovering from logical errors needs backups with point-in-time recovery.',
      },
      {
        id: 'region',
        text: 'An outage of the whole region: the standby in zone B keeps serving, because a second zone counts as a second location.',
        rationale:
          'Both zones belong to the same region and share its regional services and control plane. Surviving a regional outage needs a replica or restorable backups in another region.',
      },
      {
        id: 'app-crash',
        text: 'A faulty application release that makes every instance crash: traffic fails over to the instances next to the standby.',
        rationale:
          'Database failover concerns the database. A bad release runs in both zones at once, so zone redundancy does nothing for it; rollback and progressive delivery do.',
      },
    ],
    answer: 'zone',
    explanation:
      'Cloud providers group data centres into **regions**, and each region into **zones** (AWS calls them Availability Zones, Google Cloud simply zones). Zones are designed to fail independently: separate power, cooling and network paths, close enough for low-latency synchronous replication.\n\nA primary with a synchronous standby in another zone therefore protects against **the loss of one zone** (or of the primary\'s host or disk) without losing committed transactions.\n\nIt does not protect against everything that is **replicated**: a dropped column, a bad bulk update or a deleted table reaches the standby almost immediately. Those need **backups with point-in-time recovery**. It does not protect against failures that span **both zones**, such as a regional outage, which needs cross-region replicas or backups. And it does nothing for failures in other layers, such as a release that crashes every application instance.\n\nRedundancy covers independent hardware failures; it multiplies, rather than contains, correlated failures such as bad changes.',
    productionImplications:
      'For each failure mode, write down which mechanism covers it and test that mechanism: failover drills for zone loss, regular restores for logical corruption, a documented and rehearsed procedure for a region loss if the business needs it. Synchronous replication across zones adds commit latency, and some setups fall back to asynchronous replication when the standby is unavailable, which changes the guarantees. Check that the application tier is spread as well, and that its connection pools reconnect quickly after failover, typically through a DNS name that moves to the new primary.',
    misconceptions: [
      {
        claim: 'A replica is a backup.',
        correction: 'A replica copies mistakes as faithfully as good changes. Backups with point-in-time recovery are what restore the data from before an error.',
      },
      {
        claim: 'Running in two zones means running in two locations that cannot fail together.',
        correction: 'Zones are independent for physical failures, but they share a region and its control plane, and they share every bad change you deploy.',
      },
    ],
    modelAnswer:
      'This setup protects against losing one zone, or the primary\'s host: zones fail independently, and with synchronous replication the standby has every committed transaction, so failover loses nothing. It does not protect against logical mistakes, because a dropped column replicates in milliseconds; that is what point-in-time backups are for. It does not cover a regional outage, which needs a copy in another region, and it has nothing to say about a bad application release. I would map each failure mode to its mechanism and test each one.',
    followUps: [
      {
        prompt: 'The business asks for the shop to survive the loss of the whole region with at most five minutes of lost orders. What does that require?',
        difficulty: 'intermediate',
        keyPoints: [
          'An RPO of five minutes rules out daily backups; it needs asynchronous cross-region replication or continuous log shipping',
          'Application capacity, configuration and secrets must exist in the second region, or be creatable quickly from infrastructure as code',
          'DNS or a global load balancer to move traffic, and a decision process for declaring the region lost',
          'Regular failover exercises, and an understanding of what the cross-region lag is in practice',
        ],
      },
    ],
    prerequisites: ['Database replication', 'Backups'],
    versions: [],
    references: [
      { title: 'AWS documentation: Regions and Availability Zones', url: 'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/using-regions-availability-zones.html', kind: 'official' },
      { title: 'Google Cloud documentation: Regions and zones', url: 'https://cloud.google.com/compute/docs/regions-zones', kind: 'official' },
      { title: 'AWS documentation: Multi-AZ deployments for Amazon RDS', url: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.html', kind: 'official' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'infra-delivery-005',
    tags: ['terraform', 'infrastructure-as-code', 'drift', 'state'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'A manual console change to Terraform-managed infrastructure',
    prompt:
      'A team manages an AWS security group with Terraform, state in a remote backend. The group\'s rules are declared as inline `ingress` blocks inside the `aws_security_group` resource. During an incident, an engineer adds an inbound rule for port 5432 from `10.8.0.0/16` by hand in the cloud console. Nobody changes the Terraform configuration.\n\nWhat does the next `terraform plan` on the unchanged configuration do?',
    options: [
      {
        id: 'revert',
        text: 'It refreshes the real state, detects the rule that is not in the configuration, and proposes to remove it; applying the plan deletes the manual rule.',
        rationale:
          'Correct. `plan` refreshes by default, reports the change made outside Terraform, and computes the actions that make reality match the configuration. With inline rules the configuration describes the complete rule set, so the extra rule is to be removed.',
      },
      {
        id: 'no-change',
        text: 'It shows no changes, because Terraform compares the configuration with its state file, and the state file was not modified.',
        rationale:
          'That would be true only with `-refresh=false`. By default Terraform reads the current settings of every managed resource before planning, so it sees the new rule.',
      },
      {
        id: 'adopt',
        text: 'It records the new rule in the state and adds it to the configuration files, so that the manual fix is kept.',
        rationale:
          'Terraform never edits configuration files. A `-refresh-only` plan can update the state to match reality, but a later normal plan would still propose removing the rule because the configuration does not contain it.',
      },
      {
        id: 'error',
        text: 'It fails with an error about unmanaged changes until someone runs `terraform import` for the new rule.',
        rationale:
          'A changed attribute of a managed resource is not an error. `import` is for bringing a separate, existing resource under management, which is not what an inline rule is.',
      },
    ],
    answer: 'revert',
    explanation:
      'Terraform is **declarative**: the configuration is the desired state. A normal `plan` does three things:\n\n1. **Refresh**: read the current attributes of every resource recorded in the state from the provider API.\n2. Report anything that changed outside Terraform.\n3. Compute the actions that make the real resources match the configuration.\n\nHere the security group is managed with inline `ingress` blocks, so the provider treats the configured list as the complete set of rules. The manual rule is drift, and the plan proposes an in-place update that removes it. The next `apply`, perhaps run by someone else for an unrelated change, silently undoes the incident fix.\n\nThe detail in the prompt matters. If the rules were managed as **separate rule resources** instead of inline blocks, Terraform would know only the rules it created. A manually added rule would be a resource Terraform has never heard of, and the plan would not show it at all. Drift detection only covers what is under management.',
    productionImplications:
      'Manual changes during incidents are sometimes necessary, but they must flow back into code quickly: either commit the change to the configuration, or revert it deliberately. Run scheduled `terraform plan` jobs (or the drift detection of your platform) and alert on non-empty plans, so that drift is found before an unrelated apply reverts it. Restrict console write access in production to break-glass roles with audit logging. Do not mix inline rules and separate rule resources for the same security group: the two fight each other and every apply changes the rules back and forth.',
    misconceptions: [
      {
        claim: 'Terraform only compares the configuration with its state file.',
        correction: 'A normal plan refreshes the state from the real infrastructure first, unless refresh is disabled.',
      },
      {
        claim: 'Terraform detects every change made in the cloud account.',
        correction: 'It detects changes to resources and attributes it manages. Resources created outside Terraform are invisible to it until imported.',
      },
    ],
    modelAnswer:
      'The plan refreshes the security group from AWS, notices the extra rule, and because the rules are inline, which makes the configured list authoritative, it proposes removing it. Whoever applies next undoes the incident fix, possibly without noticing. Had the rules been separate resources, Terraform would not even see the manual rule, since it only tracks what it manages. The process fix is to bring incident changes back into code the same day and to run scheduled plans that alert on drift.',
    followUps: [
      {
        prompt: 'Two engineers run `terraform apply` on the same configuration at almost the same moment. What prevents them from corrupting the state, and what can still go wrong?',
        difficulty: 'intermediate',
        keyPoints: [
          'Remote backends support state locking; the second apply waits or fails while the lock is held',
          'Without locking, both could write state and one set of changes could be lost from it',
          'Even with locking, an apply of a plan computed before the other change can surprise; saved plans are rejected if the state changed',
          'Running applies only from CI, one pipeline per state, avoids most of this',
        ],
      },
    ],
    prerequisites: ['Infrastructure as code', 'Declarative configuration'],
    versions: [
      { tech: 'Terraform', range: '1.x', note: 'plan refreshes by default and reports changes made outside Terraform; -refresh-only is available from 0.15.4.' },
    ],
    references: [
      { title: 'Terraform documentation: terraform plan command', url: 'https://developer.hashicorp.com/terraform/cli/commands/plan', kind: 'official' },
      { title: 'Terraform tutorial: Manage resource drift', url: 'https://developer.hashicorp.com/terraform/tutorials/state/resource-drift', kind: 'official' },
      { title: 'Terraform AWS provider: aws_security_group resource', url: 'https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/security_group', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'infra-delivery-006',
    tags: ['vpc', 'cidr', 'subnets', 'ip-planning', 'cloud-networking'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Checking a subnet plan with Python',
    prompt:
      'A platform engineer plans subnets for a new VPC. The cluster will use a CNI plugin that gives every Pod an address from the node\'s subnet, as the default Amazon VPC CNI does, so subnet size limits how many Pods can run. The cloud provider reserves five addresses in each subnet, which the script accounts for.\n\nWhat does the script print?',
    exhibits: [
      {
        id: 'script',
        kind: 'code',
        language: 'python',
        code: code`
          import ipaddress

          vpc = ipaddress.ip_network("10.40.0.0/16")
          subnets = list(vpc.subnets(new_prefix=19))

          print(len(subnets))
          print(subnets[2])
          print(subnets[2].num_addresses - 5)
          print(ipaddress.ip_address("10.40.97.12") in subnets[3])
        `,
        expectedOutput: '8\n10.40.64.0/19\n8187\nTrue\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '`8`, `10.40.64.0/19`, `8187`, `True`',
        rationale:
          'Correct. A /16 holds 2^(19−16) = 8 blocks of /19. Each /19 spans 8,192 addresses, which is 32 values of the third octet, so the blocks start at .0, .32, .64, .96 and so on. Index 2 is 10.40.64.0/19, and 8,192 − 5 = 8,187. Index 3 covers 10.40.96.0 to 10.40.127.255, which contains 10.40.97.12.',
      },
      {
        id: 'off-by-one',
        text: '`8`, `10.40.32.0/19`, `8187`, `False`',
        rationale: 'This counts the list from 1. `subnets[2]` is the third block, 10.40.64.0/19, and `subnets[3]` is 10.40.96.0/19, which does contain the address.',
      },
      {
        id: 'hosts',
        text: '`8`, `10.40.64.0/19`, `8185`, `True`',
        rationale: '`num_addresses` counts every address in the block, 8,192, including the network and broadcast addresses. Only the script subtracts anything.',
      },
      {
        id: 'error',
        text: 'A `ValueError` is raised at `ip_network`, because `10.40.0.0/16` is not a valid network.',
        rationale: '`ip_network` raises `ValueError` only when host bits are set, as in `10.40.1.0/16`. 10.40.0.0 has no bits set beyond the first 16, so it is a valid network address.',
      },
    ],
    answer: 'correct',
    explanation:
      'CIDR arithmetic comes down to powers of two.\n\n- A `/16` has 2^16 = 65,536 addresses. Splitting it into `/19` blocks gives 2^(19−16) = **8** subnets of 2^13 = **8,192** addresses each.\n- 8,192 addresses are 32 × 256, so each block advances the third octet by 32: 10.40.0.0, 10.40.32.0, **10.40.64.0** (index 2), **10.40.96.0** (index 3), and so on.\n- `num_addresses` counts every address in the block. Minus the five the script subtracts gives **8,187**.\n- Index 3 runs from 10.40.96.0 to 10.40.127.255, so 10.40.97.12 is inside: **True**.\n\nThe five reserved addresses are AWS\'s rule: the network address, the next three (router, DNS, future use) and the broadcast address. Google Cloud reserves four addresses in each primary subnet range.',
    productionImplications:
      'When Pods take addresses from the VPC, IP exhaustion becomes a real failure mode: Pods stay in `ContainerCreating` because the CNI plugin cannot assign an address, even though the nodes have spare CPU and memory. Plan for nodes, Pods at peak scale, rolling-update surge and the warm address pools some CNI plugins keep per node. Choose a VPC range that does not overlap with on-premises networks, other VPCs you may peer with, or the cluster\'s Service range, because overlapping ranges cannot be routed and are painful to change later. Options when space runs out include secondary ranges, prefix delegation, or overlay networking for Pods.',
    misconceptions: [
      {
        claim: 'Every subnet loses exactly two addresses, for the network and broadcast address.',
        correction: 'That is classic IP networking. Cloud providers reserve more: AWS five per subnet, Google Cloud four per primary range.',
      },
      {
        claim: 'Pod IP addresses never come from the VPC.',
        correction: 'That depends on the CNI plugin. Overlay plugins use a separate Pod range, while VPC-native plugins assign VPC addresses, which then limit Pod density.',
      },
    ],
    modelAnswer:
      'Going from /16 to /19 adds three bits, so there are 8 subnets of 8,192 addresses each. 8,192 addresses are 32 steps of the third octet, so the subnets start at .0, .32, .64 and .96; index 2 is 10.40.64.0/19 and index 3 runs to 10.40.127.255, which contains .97.12. num_addresses is the full 8,192, minus the five reserved addresses gives 8,187. In practice that number is the ceiling on Pods and nodes per subnet with a VPC-native CNI, so I size it for peak scale plus rollout surge.',
    followUps: [
      {
        prompt: 'Each node in this cluster can hold up to 58 Pods and the CNI keeps a warm pool of addresses per node. Roughly how many nodes fit in one /19 subnet, and what do you do if that is too few?',
        difficulty: 'advanced',
        keyPoints: [
          'Each node consumes one address for itself plus one per Pod, plus warm-pool addresses: about 60 or more',
          '8,187 / ~60 is roughly 130 nodes, fewer if the warm pool is large',
          'Reduce warm pool settings, use prefix delegation, add secondary CIDR ranges, or move Pods to an overlay range',
          'Monitor free addresses per subnet and alert before exhaustion',
        ],
      },
    ],
    prerequisites: ['IPv4 addressing and CIDR notation', 'VPCs and subnets'],
    versions: [{ tech: 'Python', range: '3.3+', note: 'The ipaddress module is in the standard library.' }],
    references: [
      { title: 'Python documentation: ipaddress, IPv4/IPv6 manipulation library', url: 'https://docs.python.org/3/library/ipaddress.html', kind: 'official' },
      { title: 'AWS documentation: Subnet CIDR blocks (reserved addresses)', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html', kind: 'official' },
      { title: 'RFC 4632: Classless Inter-domain Routing (CIDR)', url: 'https://www.rfc-editor.org/rfc/rfc4632', kind: 'spec' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'infra-delivery-007',
    tags: ['github-actions', 'ci-cd-security', 'supply-chain', 'oidc', 'secrets'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Credential and supply chain risks in GitHub Actions workflows',
    prompt:
      'A team\'s public repository uses GitHub Actions to build, test and deploy to a cloud account. You review their workflows.\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'sha',
        text: 'A step that uses `some-org/some-action@v3` runs whatever the `v3` tag points to at run time; pinning a full commit SHA fixes the code.',
        rationale:
          'Correct. Tags and branches are movable references. If the action\'s repository is compromised, the tag can be moved to malicious code. GitHub\'s security guidance recommends pinning third-party actions to a full-length commit SHA.',
      },
      {
        id: 'prt',
        text: 'A `pull_request_target` workflow that checks out and builds the pull request\'s head commit lets a fork\'s author run code with the base repository\'s secrets.',
        rationale:
          'Correct. `pull_request_target` runs in the context of the base repository, with access to its secrets and a token that may have write permissions. Building untrusted code in that context hands both to the pull request author.',
      },
      {
        id: 'oidc',
        text: 'With OIDC federation, a job exchanges a GitHub-issued token for short-lived cloud credentials, so no long-lived cloud key has to be stored.',
        rationale:
          'Correct. The cloud side can restrict this by repository, branch or environment. The job requests an ID token whose claims identify the repository, ref and environment, and the cloud provider\'s trust policy decides which claims may assume which role. Nothing reusable is stored in GitHub.',
      },
      {
        id: 'masking',
        text: 'Secrets are masked in the logs, so a malicious step in a job cannot exfiltrate them.',
        rationale:
          'Masking only redacts exact matches in log output. A step can send the value over the network, encode it, or write it to an artifact. Any code running in a job that has a secret can take it.',
      },
      {
        id: 'fork-secrets',
        text: 'Workflows triggered by `pull_request` from a fork receive the repository\'s secrets, so the fork\'s changes can be deployed to a preview environment.',
        rationale:
          'Apart from `GITHUB_TOKEN`, which is read-only in that case, secrets are not passed to workflows triggered from forks. That is the reason some teams reach for `pull_request_target`, with the risk described above.',
      },
      {
        id: 'token-fixed',
        text: 'The permissions of `GITHUB_TOKEN` are fixed by the organisation settings and cannot be narrowed in an individual workflow or job.',
        rationale: 'The `permissions` key, at workflow or job level, narrows the token to what the job needs, for example `contents: read`. Organisation settings only set the default.',
      },
    ],
    answer: ['sha', 'prt', 'oidc'],
    explanation:
      'A CI system that can deploy is a production credential with a scripting engine attached. Three risks dominate.\n\n**Third-party code.** Every `uses:` runs someone else\'s code with the job\'s token and secrets. A tag such as `@v3` can be moved, so a compromised action repository can change what your pipeline runs without any change on your side. Pinning a full commit SHA makes the reference immutable; tools such as Dependabot can keep pinned SHAs up to date.\n\n**Untrusted input in a privileged context.** Workflows triggered by `pull_request` from forks run without secrets and with a read-only token, which is safe. `pull_request_target` runs with the base repository\'s secrets and token so that it can, for example, label pull requests. Checking out and executing the pull request\'s code there gives an outside contributor those privileges.\n\n**Long-lived credentials.** A cloud access key stored as a secret works from anywhere until rotated. OIDC federation replaces it with credentials issued per job, valid for minutes, and restricted by claims such as `repo`, `ref` and `environment`.\n\nMasking is a convenience against accidental printing, not a security boundary, and `GITHUB_TOKEN` should be narrowed with `permissions` in every workflow.',
    productionImplications:
      'Treat the deployment path as part of the production attack surface. Concretely: pin actions by SHA and update them through reviewed pull requests; set `permissions` to the minimum in every workflow; deploy only from protected branches into protected environments with required reviewers; federate cloud access with OIDC and scope the trust policy to the repository and environment; never run fork code in `pull_request_target` or `workflow_run` workflows that have secrets. Audit logs of the cloud account should show which workflow run assumed which role, which OIDC makes possible.',
    misconceptions: [
      {
        claim: 'Pinning an action to a major version tag is as safe as pinning a commit.',
        correction: 'Tags can be moved or deleted and recreated. Only a full commit SHA identifies fixed content.',
      },
      {
        claim: 'Masked secrets cannot leak.',
        correction: 'Masking only filters log output. Any code running in the job can read the secret and send it elsewhere.',
      },
    ],
    modelAnswer:
      'Three of these hold. Version tags on actions are mutable, so only a full commit SHA pins the code that runs with our secrets. pull_request_target runs with the base repository\'s secrets and token, so building the fork\'s head commit there gives an outsider those privileges. And OIDC federation removes long-lived cloud keys entirely: the job gets short-lived credentials, and the trust policy restricts which repository, branch or environment may assume the role. Masking is only log redaction, forks do not get secrets with plain pull_request, and the token can be narrowed per workflow with the permissions key, which I would do everywhere.',
    followUps: [
      {
        prompt: 'The team wants preview deployments for pull requests from external contributors. How can they offer that without exposing deployment credentials?',
        difficulty: 'advanced',
        keyPoints: [
          'Build and test the fork code in an unprivileged pull_request workflow with no secrets',
          'Pass only inert artifacts to a privileged follow-up workflow, and treat their content as untrusted data',
          'Require a maintainer approval or label before any privileged deployment, using environments with required reviewers',
          'Deploy into an isolated sandbox account whose credentials cannot reach production',
        ],
      },
    ],
    prerequisites: ['CI/CD pipelines', 'Secrets management'],
    versions: [],
    references: [
      { title: 'GitHub documentation: Security hardening for GitHub Actions', url: 'https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions', kind: 'official' },
      { title: 'GitHub documentation: About security hardening with OpenID Connect', url: 'https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect', kind: 'official' },
      { title: 'GitHub documentation: Events that trigger workflows (pull_request_target)', url: 'https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '24e7d0e5409dbd74', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against GitHub Docs: security hardening for GitHub Actions, OpenID Connect, events that trigger workflows (pull_request_target), automatic token authentication.' },
  },
  {
    id: 'infra-delivery-008',
    tags: ['continuous-delivery', 'progressive-delivery', 'automated-rollback', 'database-migrations', 'pipeline-design'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Designing the path from merge to production for thirty services',
    prompt:
      'A payments company has about thirty backend services on Kubernetes, owned by six teams. Releases happen every two weeks: a release manager collects changes, deploys everything to staging, runs a manual test day, and then deploys to production on a Thursday evening. Most incidents happen in the 24 hours after a release, and rollbacks often fail because of database changes.\n\nLeadership wants every team to deploy independently, several times a day, with fewer incidents. You are asked to design the delivery pipeline and the practices around it. What do you propose, and how do you get there?',
    rubric: [
      { id: 'build-once', text: 'Builds one immutable artefact per commit, tests it, and promotes the same digest through environments; configuration injected per environment', weight: 2, level: 'must' },
      { id: 'automated-gates', text: 'Replaces the manual test day with automated gates at the right levels: unit, contract tests between services, a small set of end-to-end smoke tests', weight: 3, level: 'must' },
      { id: 'progressive', text: 'Uses progressive delivery in production: canary or staged rollout with automated analysis of error rate, latency and a business metric, and automatic rollback', weight: 3, level: 'must' },
      { id: 'migrations', text: 'Decouples schema changes from code: expand and contract migrations so that old and new versions run against the same schema and rollback stays possible', weight: 3, level: 'must' },
      { id: 'decouple-release', text: 'Separates deployment from release with feature flags, including flag hygiene and ownership', weight: 2, level: 'senior' },
      { id: 'independence', text: 'Makes independent deployment safe across services: backward-compatible APIs and events, consumer-driven contracts, versioning rules', weight: 2, level: 'senior' },
      { id: 'observability', text: 'Ties deployments to observability: deploy markers, per-version metrics, SLO-based alerts, fast mean time to detect', weight: 2, level: 'senior' },
      { id: 'migration-path', text: 'Plans the transition incrementally: a pilot team, a paved-road pipeline template, measured with DORA metrics (deployment frequency, lead time, change failure rate, time to restore)', weight: 2, level: 'staff' },
      { id: 'controls', text: 'Addresses the controls a payments company needs: audit trail, approvals as code, separation of duties satisfied by the pipeline rather than by a release manager', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Keeps a shared staging environment and a manual test day as the main quality gate while increasing frequency',
      'Treats rollback as always possible without discussing schema and event compatibility',
      'Proposes a big-bang switch of all teams to a new pipeline at once',
      'Defines success as deployment frequency alone, without change failure rate or recovery time',
      'Ignores compliance and audit requirements of a payments context',
    ],
    explanation:
      'The current process batches risk: two weeks of changes from thirty services land together, which makes failures likely, hard to attribute and hard to undo. The target is the opposite: small changes, each deployed alone, detected early and reversed cheaply.\n\n**The pipeline.** Every merge to the main branch builds one image, tagged by commit and referenced by digest. Unit and component tests run before merge; contract tests verify that the service still satisfies its consumers\' expectations and that it can still read what its providers send. The same digest is deployed to a pre-production environment for a short automated smoke suite and then to production. Environment differences live in configuration, not in the artefact.\n\n**Production as the final gate.** A canary (or a staged rollout by zone or by cell) sends a small share of traffic to the new version, compares error rate, latency percentiles and a business signal such as payment authorisation rate with the baseline, and promotes or rolls back automatically. Feature flags separate deploying code from exposing behaviour, which lets incomplete work ship dark and lets product decide on release timing.\n\n**Rollback needs compatibility.** Rollback fails today because migrations and code change together. With **expand and contract**, a release only adds (columns, tables, event fields), both versions work against the expanded schema, and the destructive contract step happens in a later release once nothing uses the old shape. The same rule applies to APIs and events.\n\n**Controls.** In a payments company, the release manager also served as a control. The pipeline must take over that role: every production change linked to a reviewed pull request, approvals and policies as code, an immutable audit log of who deployed what and when, and separation of duties provided by mandatory review rather than by a hand-off.\n\n**Getting there.** Start with one team and one service, build a paved-road pipeline template, measure the four delivery metrics from Accelerate (deployment frequency, lead time, change failure rate, time to restore; the current DORA guide adds a fifth, deployment rework rate) before and after, and onboard teams one by one; the shared staging environment and the release train are retired last, not first.',
    productionImplications:
      'Fast delivery moves risk management from a calendar event into the system. That only works with good per-version telemetry, alerting on SLOs that fires within minutes, and the authority for every team to roll back without a meeting. The cost is real: contract testing, canary analysis tooling and expand and contract discipline take engineering time, and feature flags become debt unless every flag has an owner and an expiry. The usual signs of success are a higher deployment frequency together with a lower change failure rate and a shorter time to restore; if frequency rises while the failure rate does too, the gates are not doing their job.',
    misconceptions: [
      {
        claim: 'Deploying more often means taking more risk.',
        correction:
          'Smaller deployments carry less change each, are easier to attribute and to undo, and the data from delivery research associates high frequency with lower change failure rates.',
      },
      {
        claim: 'A rollback button makes every deployment reversible.',
        correction: 'Code can be rolled back; data and published events cannot. Reversibility has to be designed in through backward-compatible schemas and contracts.',
      },
    ],
    modelAnswer:
      'The root problem is batching: two weeks of changes from thirty services go out together, so failures are likely and hard to attribute, and rollbacks fail because schema and code change at once. I would move to small, independent deployments with automated gates.\n\nEach merge builds one image, identified by digest, that is promoted unchanged. The manual test day is replaced by tests at the right level: unit and component tests before merge, consumer-driven contract tests between services so a team can deploy without coordinating, and a thin smoke suite in pre-production. Production becomes the last gate: a canary with automated comparison of errors, latency and a business metric like authorisation rate, and automatic rollback. Feature flags separate deploying from releasing.\n\nRollback only works with compatibility, so migrations follow expand and contract: add first, switch code, remove later, and the same for API and event fields. Because this is payments, the pipeline has to carry the controls the release manager provided: reviewed changes, approvals as code and an audit trail of every deployment.\n\nI would roll this out with one pilot team and a reusable pipeline template, measure deployment frequency, lead time, change failure rate and time to restore, and retire the release train only when the teams no longer need it.',
    followUps: [
      {
        prompt: 'A team says their service cannot use canaries because it consumes Kafka events, not HTTP requests. How do you deliver progressively for event consumers?',
        difficulty: 'expert',
        keyPoints: [
          'Partition-based canary: run the new version as a few consumers in the same group so it owns a subset of partitions, and compare processing errors and lag',
          'Or a shadow consumer in a separate group that processes events without side effects and compares results',
          'Feature flags around new processing logic, enabled for a subset of keys or tenants',
          'Consumers must stay compatible with the event schema in both directions; rollback must not leave half-processed state',
        ],
        modelAnswer:
          'Progressive delivery does not need HTTP; it needs a way to give the new version a slice of the work and compare. With Kafka the natural slice is partitions: I add one consumer with the new version to the same group, it gets a share of the partitions, and I compare its error rate, processing latency and lag with the old consumers before replacing them. If side effects are risky, I run a shadow consumer in its own group that processes the same events without writing, and compare outputs. For logic changes, a feature flag keyed by tenant or entity lets me enable it for a subset. And the event schema must work for both versions, because during the rollout both are reading the same topic.',
      },
      {
        prompt: 'The compliance team insists that a second person must approve every production change. How do you satisfy that requirement without reintroducing a release manager?',
        difficulty: 'expert',
        keyPoints: [
          'The mandatory code review of the pull request is the second-person approval, enforced by branch protection',
          'The pipeline guarantees that only reviewed commits from the protected branch can reach production, with no manual path around it',
          'An immutable audit trail links each deployment to the commit, the reviewer, the pipeline run and the artefact digest',
          'Break-glass access exists for emergencies, is logged and reviewed afterwards',
        ],
        modelAnswer:
          'I would move the approval to where the change is decided: the pull request. Branch protection requires a review by someone other than the author, and the pipeline is the only path to production, deploying only artefacts built from commits on the protected branch. Every deployment record links the digest, the commit, the author, the reviewer and the pipeline run, so an auditor can trace any production change to a second person\'s approval. Direct production access is limited to a break-glass role that is logged and reviewed after use. That satisfies separation of duties more strongly than a release manager skimming a list of fifty changes on a Thursday evening.',
      },
    ],
    prerequisites: ['Release strategies', 'Backward-compatible schema changes', 'Contract testing'],
    versions: [],
    references: [
      { title: 'Continuous Delivery (Humble, Farley)', kind: 'book', locator: 'Chapter 5, Anatomy of the Deployment Pipeline' },
      { title: 'Accelerate (Forsgren, Humble, Kim)', kind: 'book', locator: 'Chapter 2, Measuring Performance' },
      { title: 'The Site Reliability Workbook, chapter 16: Canarying Releases', url: 'https://sre.google/workbook/canarying-releases/', kind: 'book', locator: 'Chapter 16, Canarying Releases' },
      { title: 'DORA: Software delivery performance metrics', url: 'https://dora.dev/guides/dora-metrics/', kind: 'official' },
      { title: 'Martin Fowler: Feature Toggles', url: 'https://martinfowler.com/articles/feature-toggles.html', kind: 'article' },
      { title: 'Martin Fowler: ParallelChange (expand and contract)', url: 'https://martinfowler.com/bliki/ParallelChange.html', kind: 'article' },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'rubric', 'explanation'], limitations: 'Technical claims were read against sources. Rubric, red flags and compliance reasoning are guidance, read for balance and not verified as fact.', fingerprint: '3a421919611ec5de' },
  },
  {
    id: 'infra-delivery-009',
    tags: ['build-once', 'artifact-promotion', 'image-digest', 'reproducibility', 'dependency-pinning'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Production fails where staging passed, with the same commit',
    prompt:
      'Release 1.8.0 of `billing-service` passed all tests in staging. In production it fails on every invoice with a validation error that staging never showed. Configuration was compared and is identical apart from hostnames and credentials. The pipeline log and the Dockerfile are shown; `requirements.txt` contains lines such as `pydantic>=2` and `httpx>=0.27`.\n\nWhat is the most likely cause, and what is the lasting fix?',
    exhibits: [
      {
        id: 'pipeline',
        kind: 'code',
        language: 'plaintext',
        title: 'Pipeline log (abridged)',
        code: code`
          [2026-11-24 10:02] staging    checkout v1.8.0 (commit 4e1c9a7)
          [2026-11-24 10:02] staging    docker build -t registry.example/billing:staging-1.8.0 .
          [2026-11-24 10:06] staging    pushed sha256:91b4...e07a
          [2026-11-24 10:09] staging    deploy billing:staging-1.8.0  OK
          [2026-11-30 16:40] production checkout v1.8.0 (commit 4e1c9a7)
          [2026-11-30 16:40] production docker build -t registry.example/billing:prod-1.8.0 .
          [2026-11-30 16:44] production pushed sha256:5d2f...a913
          [2026-11-30 16:47] production deploy billing:prod-1.8.0  OK
        `,
      },
      {
        id: 'dockerfile',
        kind: 'code',
        language: 'bash',
        title: 'Dockerfile',
        code: code`
          FROM python:3.12-slim
          WORKDIR /app
          COPY requirements.txt .
          RUN pip install --no-cache-dir -r requirements.txt
          COPY billing/ ./billing/
          USER 10001
          CMD ["gunicorn", "--bind", "0.0.0.0:8000", "billing.wsgi:app"]
        `,
      },
    ],
    options: [
      {
        id: 'rebuild',
        text: 'Production runs a different artefact: the rebuild resolved the floating base tag and open version ranges to newer releases. Promote the tested digest.',
        rationale:
          'Correct. Build once, promote the tested digest, and pin dependencies with a lock file. The rebuild six days later produced a different image. The two digests differ although the commit is the same. `python:3.12-slim` and `pydantic>=2` resolve to whatever is newest at build time, so the production image can contain a newer library release with stricter validation that staging never tested.',
      },
      {
        id: 'stale-cache',
        text: 'The production runner reused cached layers from an older build, so production runs outdated dependencies. Disable the layer cache in the production pipeline.',
        rationale:
          'A cache hit would make the image more like earlier builds, not introduce new behaviour. Disabling the cache would make every build resolve the newest versions, which makes this problem more likely, not less.',
      },
      {
        id: 'node-cache',
        text: 'The production nodes started an old image cached under the same tag because of `imagePullPolicy: IfNotPresent`. Set the pull policy to `Always`.',
        rationale:
          'The tag `prod-1.8.0` was created for this release, so no node can have an older image under that name. Pull policy problems arise when a tag is reused, which is another reason to deploy by digest.',
      },
      {
        id: 'traffic',
        text: 'Production traffic contains invoice data that staging never sees, so the bug stays hidden. Copy anonymised production data to staging and repeat the test day.',
        rationale:
          'Better test data is valuable, but it does not explain why the same commit behaves differently, and the evidence points elsewhere: the artefacts themselves differ. Testing a different image than the one deployed would remain the problem.',
      },
    ],
    answer: 'rebuild',
    explanation:
      'The log shows the decisive fact: **one commit, two digests**. Building the same source twice did not produce the same image, because the build has inputs outside the repository that change over time:\n\n- `FROM python:3.12-slim` is a moving tag that is updated with every patch release and base image rebuild;\n- `pydantic>=2` and `httpx>=0.27` accept any newer release, so `pip install` resolves whatever is newest on the day of the build.\n\nSix days passed between the builds. A new minor release of a dependency with stricter validation is entirely plausible, and only the production image contains it. Staging tested something that was never deployed to production.\n\nThe lasting fix has two parts:\n\n1. **Build once, promote by digest.** Build the image a single time per commit, run all tests against it, and deploy that exact digest to each environment. Environment differences belong in configuration, not in separate builds.\n2. **Make builds reproducible.** Pin the base image by digest (with automation proposing updates), and install from a lock file with exact versions and hashes, so that dependency changes arrive as reviewed changes instead of silently at build time.',
    productionImplications:
      'Rebuilding per environment also breaks security and audit guarantees: the scanned, signed and tested image is not the one that runs. Deploying by digest (`image@sha256:...`) makes the manifest refer to exact content, which also removes tag-reuse and pull-policy surprises. Rebuilding to pick up patches is still necessary, but it should be a new artefact that goes through the same pipeline, not a side effect of deploying to the next environment. Recording the dependency list (an SBOM) per image makes questions like "which version of pydantic runs in production" answerable in seconds.',
    misconceptions: [
      {
        claim: 'The same commit always produces the same image.',
        correction: 'Only if every build input is pinned. Floating base tags and open version ranges make the result depend on the day of the build.',
      },
      {
        claim: 'Separate builds per environment are needed because each environment has different configuration.',
        correction: 'Configuration should be injected at deploy or run time. The artefact should be identical across environments.',
      },
    ],
    modelAnswer:
      'The giveaway is that the same commit produced two different digests. The pipeline rebuilds for each environment, and the build has floating inputs: the slim base tag and dependency ranges like pydantic greater or equal to 2. Six days apart, production almost certainly got a newer library release that staging never tested. The fix is to build once per commit, test that image, and promote the same digest to every environment with configuration injected separately, and to make builds reproducible by pinning the base image by digest and installing from a lock file, with updates arriving as reviewed pull requests.',
    followUps: [
      {
        prompt: 'If you pin everything, how do you still get security patches for the base image and dependencies in time?',
        difficulty: 'advanced',
        keyPoints: [
          'Automated update pull requests for base image digests and lock file entries',
          'Scheduled rebuilds that produce new artefacts and pass through the normal pipeline',
          'Vulnerability scanning of deployed images that triggers prioritised updates',
          'A service level for applying critical patches, with an owner',
        ],
      },
    ],
    prerequisites: ['Container images and tags', 'Dependency management'],
    versions: [],
    references: [
      { title: 'Continuous Delivery (Humble, Farley)', kind: 'book', locator: 'Chapter 5, Anatomy of the Deployment Pipeline: only build your binaries once' },
      { title: 'Docker documentation: Building best practices (pin base image versions)', url: 'https://docs.docker.com/build/building/best-practices/', kind: 'official' },
      { title: 'pip documentation: Repeatable installs', url: 'https://pip.pypa.io/en/stable/topics/repeatable-installs/', kind: 'official' },
      { title: 'Kubernetes documentation: Images (image digests and pull policy)', url: 'https://kubernetes.io/docs/concepts/containers/images/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
])
