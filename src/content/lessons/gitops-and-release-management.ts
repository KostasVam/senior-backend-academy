import { code, defineLessons } from '../define'

export default defineLessons([
  {
    id: 'gitops-and-release-management',
    title: 'GitOps and release management: desired state in Git, rollback by commit',
    objectives: [
      { concept: 'gitops-reconciliation', objective: 'gitops-model' },
      { concept: 'gitops-reconciliation', objective: 'gitops-rollback' },
    ],
    level: 3,
    prerequisites: ['ci-cd-pipelines', 'kubernetes-workloads', 'online-schema-migration'],
    minutes: 45,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['ci-cd-pipelines', 'kubernetes-workloads', 'online-schema-migration'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [{ kind: 'question', id: 'infra-delivery-015' }],
      },
      {
        id: 'push-pull',
        type: 'explanation',
        title: 'Push deployments and pull reconciliation',
        depths: {
          refresher: [
            '- **Push:** the pipeline holds cluster credentials and runs `kubectl apply` or `helm upgrade` at the end of a run.',
            '- **Pull (GitOps):** an agent inside the environment watches a Git repository and keeps the cluster matching it; the pipeline only commits.',
            '- OpenGitOps names four principles: declarative, versioned and immutable, pulled automatically, continuously reconciled.',
            '- Promotion is a commit that changes an image digest in the environment’s configuration; rollback is a revert of that commit.',
            '- Drift (a manual change in the cluster) is detected by the agent and, if self-healing is on, reverted.',
          ].join('\n'),
          foundational: [
            'The CI/CD lesson ended with a deploy job that pushes a digest into an environment. That job needs credentials for the cluster, and once it has finished, nothing watches whether the cluster still looks like what was deployed. GitOps changes both.',
            '',
            '**The principles.** The OpenGitOps project defines GitOps by four principles: the desired state is expressed **declaratively**; it is stored in a way that is **versioned and immutable**, with a complete history; software agents **pull** it automatically from that source; and they **continuously reconcile** the actual state towards it. Git is the usual store, and a controller in the cluster is the usual agent.',
            '',
            '**What moves where.** CI still builds once, tests the image and records the digest. Instead of deploying, it opens a pull request in a configuration repository that changes the environment’s image reference to the new digest. Merging that pull request is the deployment decision. The agent in the environment notices the new commit and applies it. The cluster credentials stay inside the cluster; CI only needs permission to open pull requests.',
            '',
            '**What you gain.** The configuration repository’s history is the deployment log: who changed what, when, reviewed by whom. Promotion between environments is the same change in another directory or branch, reviewed again. And because the agent keeps comparing, a manual `kubectl edit` shows up as drift instead of silently persisting.',
            '',
            '**Common misconceptions.** "GitOps means no pipeline": CI still builds and tests; only the deploy step changes. "The agent undoes every manual change": only if it is configured to; see below.',
          ].join('\n'),
          mechanism: [
            '**Argo CD.** Argo CD is a Kubernetes controller that compares the live state of an application with the target state in Git (a branch, a tag or a commit) and reports it as `Synced` or `OutOfSync`. With an automated sync policy, it applies new commits itself, and its documentation says pipelines then only need to commit to Git. Two settings change what "automated" means: **prune**, which deletes resources removed from Git, and **self-heal**, which reverts changes made directly in the cluster. Both are off by default. Argo CD checks for new commits on a polling interval (the documented default reconciliation timeout is 120 seconds plus up to 60 seconds of jitter), and a webhook from the Git server can shorten that. Its documentation also notes that its own rollback feature cannot be used on an application with automated sync: with GitOps, rollback is a commit.',
            '',
            '**Flux.** Flux splits the job: source controllers fetch Git repositories (or Helm repositories, buckets, OCI artifacts) into artifacts, and a Kustomization reconciles the cluster against an artifact on an interval (`.spec.interval`, which the Kustomization API reference marks as a required field; Flux’s core concepts page describes five minutes as the default, so set the interval explicitly rather than rely on either page). Flux’s documentation says changes made with `kubectl edit`, `patch` or `delete` are reverted promptly by the next reconciliation unless the object is suspended or the change is committed.',
            '',
            '**Taught, not executed.** No Academy lab installs Argo CD or Flux. The cloud-platform-lab lists running one of them against a Git server inside the kind cluster as an optional challenge; its reference labs promote by a render step instead.',
          ].join('\n'),
        },
        simplifications: [
          'Repository layout (one repository per environment, directories per environment, or branches) is a team choice; the examples use one configuration repository with a directory per environment.',
          'Image update automation, which lets an agent open the promotion commit itself, is left out.',
        ],
      },
      {
        id: 'promotion-table',
        type: 'diagram',
        title: 'Where each step of a release lives',
        purpose:
          'Read down the "Recorded in" column. In a push pipeline the deployment exists only as a job log; with GitOps every promotion and rollback is a reviewed commit.',
        exhibit: {
          id: 'push-vs-pull',
          kind: 'table',
          title: 'A release with a push pipeline and with GitOps',
          columns: ['Step', 'Push pipeline', 'GitOps', 'Recorded in (GitOps)'],
          rows: [
            ['Build and test', 'CI builds once, tests, records the digest', 'the same', 'CI run, registry'],
            ['Deploy to staging', 'CI job runs helm upgrade with cluster credentials', 'pull request sets the staging digest; agent applies the merged commit', 'configuration repository commit'],
            ['Promote to production', 'CI job, gated by an environment approval', 'pull request sets the production digest; reviewer merges; agent applies', 'configuration repository commit and review'],
            ['Detect a manual change', 'nothing, until the next deploy overwrites it', 'agent reports OutOfSync; reverts it if self-heal is on', 'agent status and events'],
            ['Roll back', 'rerun an older job or helm rollback', 'revert the promotion commit; agent applies it', 'revert commit'],
          ],
          caption: 'Constructed comparison for teaching, based on the OpenGitOps principles and the Argo CD and Flux documentation read on 2026-12-14.',
        },
        alt: 'A table comparing five release steps. Build and test are the same in both models. Deploying to staging is a CI job with cluster credentials in a push pipeline, and a merged pull request applied by the agent in GitOps. Promoting to production is a gated CI job in push, and a reviewed pull request applied by the agent in GitOps. A manual change goes unnoticed in push, while the GitOps agent reports it out of sync and reverts it if self-heal is enabled. Rollback is an older job or a helm rollback in push, and a revert commit in GitOps. In GitOps each step except build is recorded as a commit or as agent status.',
      },
      {
        id: 'releases',
        type: 'explanation',
        title: 'Release management and the limits of a revert',
        depths: {
          foundational: [
            '**Versions.** A release needs a name people can talk about and a reference machines can deploy. Semantic Versioning gives the first: MAJOR for incompatible API changes, MINOR for compatible features, PATCH for compatible fixes, and a released version must never be modified; a fix is a new version. The digest gives the second. Record both together in the release notes and in the promotion commit.',
            '',
            '**What a revert restores.** Reverting a promotion commit makes Git describe the previous desired state, and the agent makes the cluster match it: the previous image, the previous ConfigMaps, the previous replica count. That covers everything Kubernetes holds.',
            '',
            '**What a revert cannot restore.** Anything the bad release changed outside the manifests stays changed:',
            '',
            '- **Schema and data.** A migration that dropped a column ran against the database, not against Git. The old code may now fail against the new schema, and the dropped data is gone unless restored from a backup.',
            '- **External side effects.** Emails sent, payments captured, webhooks delivered.',
            '- **Messages and contracts.** Events published in a new format are already in the topic; consumers must still read them after the rollback.',
            '- **Resources the agent does not prune.** With prune off, an object the release added stays in the cluster after the revert.',
            '',
            'This is why the CI/CD lesson insisted on expand and contract: a release that only expands the schema can be rolled back by a revert; a release that also contracts it cannot.',
          ].join('\n'),
          production: [
            '**Decide in advance.** For each release, write down whether it is revertible by commit and, if not, what the forward fix is. Use feature flags so that turning a behaviour off does not need a deployment at all; the SRE workbook describes flags as a way to separate a feature launch from a binary release.',
            '',
            '**Self-heal and incidents.** With self-heal on, a hand-made emergency change (scaling up, pausing a CronJob) is reverted by the agent: Argo CD re-syncs after its short self-heal timeout, Flux at its next reconciliation. Make the emergency change by commit, or suspend reconciliation for that application on purpose and record that you did.',
          ].join('\n'),
        },
        simplifications: [
          'Release notes, changelogs and approval workflows vary by organisation; the lesson only fixes what they must contain: the version, the digest and whether the release can be reverted.',
        ],
      },
      {
        id: 'worked-rollback',
        type: 'worked-example',
        title: 'Worked example: planning the rollback before promoting',
        problem:
          'Release 3.1.0 of the `ledger` service adds a nullable `currency` column and starts writing it; it also publishes a new optional field in its `EntryPosted` event. Production is managed by an Argo CD application with automated sync, self-heal on and prune off. Write the rollback plan that goes into the promotion pull request.',
        assumptions: [
          'The migration runs as a Kubernetes Job in the same commit as the new image.',
          'Consumers of `EntryPosted` ignore fields they do not know.',
        ],
        steps: [
          {
            text: 'List what the promotion commit changes: the image digest in `environments/production/ledger/kustomization.yaml` and the new migration Job.',
            why: 'A revert undoes exactly the commit, so you need to know what the commit contains.',
            code: {
              language: 'yaml',
              code: code`
                images:
                  - name: registry.example/ledger
                    digest: sha256:4f1c…   # 3.1.0, previously sha256:9ab2… (3.0.4)
              `,
            },
          },
          {
            text: 'Classify the schema change: adding a nullable column is an expand step. Version 3.0.4 does not read the column, so it keeps working if the code is reverted.',
            why: 'Compatibility of the old code with the new schema decides whether a revert is safe.',
          },
          {
            text: 'Classify the event change: a new optional field that consumers ignore. Events already published with the field stay readable after a rollback.',
            why: 'Messages outlive the release; their compatibility must hold in both directions.',
          },
          {
            text: 'Write what the revert will not undo and what to do about it.',
            why: 'The revert restores the image and the manifests. The `currency` column and the values written into it stay; that is harmless now, but the later contract step must not run until 3.1.0 is final. Because prune is off, the completed migration Job object also stays in the cluster after the revert: the revert removes it from Git, but automated sync does not delete resources that are no longer defined there. Plan to remove it deliberately, for example with a one-off sync with pruning, and record that you did.',
            learnerCompletes: true,
          },
          {
            text: 'State the rollback trigger and the action: if error rate or latency for ledger diverge from 3.0.4 beyond the agreed thresholds within 30 minutes, revert the promotion commit; nobody runs `kubectl` against production.',
            why: 'With automated sync and self-heal, a manual rollback in the cluster is reverted; the commit is the rollback.',
          },
        ],
        result:
          'The promotion pull request states that 3.1.0 is revertible by commit, names what stays behind (the column, its values, the Job object), sets the trigger, and defers the contract step to a later, separate release.',
        incorrectApproach: {
          approach: 'Plan to roll back by running `argocd app rollback` or `kubectl set image` to the previous digest if something goes wrong.',
          whyItFails:
            'Argo CD documents that its rollback cannot be performed against an application with automated sync, and with self-heal on, a manual `kubectl` change is reverted to what Git says. Git still says 3.1.0, so the cluster returns to the bad release.',
        },
      },
      {
        id: 'apply-promotion',
        type: 'application',
        title: 'Application: order a GitOps promotion',
        item: { kind: 'question', id: 'infra-delivery-016' },
      },
      {
        id: 'transfer-revert',
        type: 'transfer',
        title: 'Transfer: a revert after a destructive release',
        item: { kind: 'question', id: 'infra-delivery-017' },
        shift:
          'The worked release only expanded the schema; this one has already contracted it and sent emails, so the revert restores the manifests but not the system.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'GitOps keeps desired state in Git and lets an agent in the environment pull and reconcile it; CI builds and tests, then only commits.',
          'Cluster credentials stay inside the cluster, and the configuration history is the deployment log.',
          'In Argo CD, automated sync does not prune or self-heal unless you enable them; Flux reverts manual edits on its next reconciliation.',
          'Promotion is a reviewed commit that changes a digest; rollback is a revert of that commit, not a manual change in the cluster.',
          'A revert restores manifests, not schemas, data, sent messages or external side effects; plan releases so that expand and contract happen in separate releases.',
          'Name releases with semantic versions and record the digest with them; a released version is never changed.',
        ],
      },
    ],
    completion: { attempt: ['apply-promotion', 'transfer-revert'] },
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'feeb158a37df49ac',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
