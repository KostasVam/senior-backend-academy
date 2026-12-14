import { code, defineLessons } from '../define'

export default defineLessons([
  {
    id: 'cicd-pipelines-and-artifact-promotion',
    title: 'CI/CD pipelines: build once, promote by digest, and keep the gates honest',
    objectives: [
      { concept: 'ci-cd-pipelines', objective: 'cicd-build-once' },
      { concept: 'ci-cd-pipelines', objective: 'cicd-supply-chain' },
      { concept: 'ci-cd-pipelines', objective: 'cicd-gates-rollback' },
    ],
    level: 3,
    prerequisites: ['container-images', 'software-supply-chain', 'online-schema-migration'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['container-images', 'software-supply-chain', 'online-schema-migration'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [{ kind: 'question', id: 'infra-delivery-009' }],
      },
      {
        id: 'build-once',
        type: 'explanation',
        title: 'Stages, artifacts and promotion by digest',
        depths: {
          refresher: [
            '- A pipeline turns a commit into a running release through stages: build, test, publish, deploy to staging, verify, deploy to production.',
            '- **Build once.** Build one artifact per commit, test that artifact, and promote the same artifact to every environment. Only configuration differs between environments.',
            '- Identify the artifact by its **digest** (`repository@sha256:…`), which is immutable; tags such as `latest` or `staging` can be moved.',
            '- Tests gate publication: a job that publishes must depend on the jobs that test, and a failed test must stop it.',
            '- Caches speed up builds but are inputs too: they must never hold secrets, and low-trust workflows must not write them.',
          ].join('\n'),
          foundational: [
            'Continuous integration means every change is merged often and checked automatically; continuous delivery means every change that passes the checks could be released. The pipeline is the machine that does both, and its job is to make "what we tested" and "what we run" the same thing.',
            '',
            '**Build once, promote the artifact.** The build stage produces one artifact, here a container image, from one commit. Every later stage works on that image: the tests run inside it, staging runs it, production runs it. Humble and Farley call this "only build your binaries once": if each environment rebuilds from the same commit, it can pick up a different base image, a newer dependency or a different compiler, and what reaches production was never tested. The quick-check question showed exactly that failure.',
            '',
            '**Name it by digest.** A registry stores an image under a digest computed from its content, and lets you attach tags to it. The Kubernetes documentation explains that a digest identifies one specific image version and never changes, while a tag can be moved to another image at any time, and advises against `:latest` in production. So the pipeline records the digest when it publishes, and promotion means "deploy this digest to the next environment", never "deploy whatever `:staging` points at now".',
            '',
            '**Configuration is the only difference.** Database addresses, feature-flag settings and replica counts come from the environment, not from the image. An image that contains a staging URL cannot be promoted.',
            '',
            '**Caching.** Docker reuses a cached layer only if the instruction and everything before it are unchanged; when a layer changes, every later layer is rebuilt. Copying the dependency manifest and installing dependencies before copying the sources keeps the slow step cached. A CI cache (GitHub’s `actions/cache`, for example) is a separate store keyed by you. GitHub documents that caches are scoped to branches, that a pull request can read caches from its base branch, and that you should never put sensitive information in a cache.',
            '',
            '**Common misconceptions.** "Same commit, same image": not if the build is repeated later, because base images and unpinned dependencies move. "The tag is the version": a tag is a pointer; the digest is the version.',
          ].join('\n'),
          mechanism: [
            '**What a stage depends on.** In GitHub Actions, `needs:` orders jobs: if a needed job fails or is skipped, its dependents are skipped unless they use a condition such as `always()`. `continue-on-error: true` makes a failing step or job count as a success, so a test job with it no longer gates anything. These two settings decide whether your "gate" is a gate.',
            '',
            '**Passing the artifact forward.** A job can publish outputs (`$GITHUB_OUTPUT`), and later jobs read them as `needs.<job>.outputs.<name>`. The build or publish job outputs the digest; deploy jobs take the digest as input. Nothing downstream should ever run `docker build` again.',
            '',
            '**Testing the artifact, not the source.** Unit tests on the source tree are fast and useful, but the gate that matters is the one run against the built image: it catches a missing file in the image, a wrong entrypoint or a dependency that resolved differently.',
          ].join('\n'),
        },
        simplifications: [
          'Examples use GitHub Actions; other CI systems name the same ideas differently. A short Jenkins comparison follows later in the lesson.',
          'Signing images and generating provenance are covered in the software supply chain lesson, not here.',
        ],
      },
      {
        id: 'trust',
        type: 'explanation',
        title: 'Who can change what the pipeline does',
        depths: {
          foundational: [
            'A pipeline holds credentials that can change production, and it runs code from many people. GitHub’s secure-use reference lists the controls, and the review question later in this lesson tests them.',
            '',
            '**Least-privilege token.** Every workflow run gets a `GITHUB_TOKEN`. Set its permissions explicitly with `permissions:` at workflow or job level: as soon as you name one permission, every permission you did not name becomes `none`. A build job needs `contents: read`; only the job that comments on a pull request needs `pull-requests: write`.',
            '',
            '**Pinned actions.** A third-party action referenced by tag (`@v2`) runs whatever the tag points at today. Pinning to a full commit SHA makes the reference immutable; GitHub advises checking that the SHA comes from the action’s own repository, not a fork. GitHub now also documents a workflow dependency lockfile that supersedes SHA pinning for repositories that adopt it; the principle is the same: the code you run is fixed and reviewed.',
            '',
            '**Untrusted input is code if you interpolate it.** An expression such as `${{ github.event.pull_request.title }}` inside a `run:` script is pasted into the shell script before it runs. A title containing `"; curl … | sh; "` becomes a command. GitHub lists the context fields an attacker controls (titles, bodies, branch names, commit messages, labels, emails and others) and recommends passing them through an environment variable, so the shell treats them as data.',
            '',
            '**Trigger choice.** A `pull_request` workflow from a fork runs without secrets and with a read-only token. A `pull_request_target` workflow runs in the context of the base repository’s default branch, with its secrets and a token that can write, so GitHub says such workflows must not explicitly check out untrusted code. Checking out the pull request’s head commit there and running its build gives the fork author your secrets.',
            '',
            '**Secrets.** Prefer short-lived credentials through OpenID Connect over stored cloud keys. GitHub warns that masking secrets in logs is not guaranteed, and that a secret passed as a command-line argument can be seen by other code running on the same runner; pass secrets through environment variables or files instead.',
          ].join('\n'),
        },
        simplifications: [
          'Self-hosted runners and their isolation are left out; GitHub advises against using them for public repositories.',
        ],
      },
      {
        id: 'trigger-table',
        type: 'diagram',
        title: 'What each trigger is trusted with',
        purpose:
          'Compare the rows for a fork pull request. The same contributor gets no secrets under `pull_request` and full secrets under `pull_request_target`, which is why the second must never run their code.',
        exhibit: {
          id: 'triggers',
          kind: 'table',
          title: 'GitHub Actions triggers and what a run receives',
          columns: ['Trigger', 'Code that runs', 'Secrets', 'Token for a fork contributor', 'Safe use'],
          rows: [
            ['pull_request (from a fork)', 'the pull request’s merge commit', 'none (apart from GITHUB_TOKEN)', 'read-only', 'build and test untrusted code'],
            ['pull_request_target', 'the workflow from the base repository’s default branch', 'available', 'can be granted write', 'label or comment using metadata only; never check out and run the head commit'],
            ['push to main', 'the pushed commit', 'available', 'not applicable', 'publish the artifact, deploy to staging'],
            ['workflow_dispatch', 'the chosen ref', 'available', 'not applicable', 'manual promotion, gated by an environment'],
          ],
          caption: 'Summarised from GitHub’s documentation on events that trigger workflows and on secure use, read on 2026-12-14.',
        },
        alt: 'A table of four GitHub Actions triggers. A pull_request run from a fork runs the pull request’s merge commit without secrets and with a read-only token, so it is safe for building untrusted code. A pull_request_target run executes the base repository’s workflow with secrets and a token that can be granted write access, so it must only use metadata and never check out the head commit. A push to main has secrets and is where publishing and staging deployment belong. A workflow_dispatch run is manual and suits promotion gated by an environment.',
      },
      {
        id: 'gates',
        type: 'explanation',
        title: 'Gates you can trust and releases you can undo',
        depths: {
          foundational: [
            '**Flaky tests.** A test that sometimes fails without a code change teaches the team to ignore red builds. Martin Fowler calls non-deterministic tests a "virulent infection" and recommends a quarantine: move the flaky test out of the gating suite, keep running it separately, fix it quickly, and limit the quarantine’s size and age. Blind retries (`for i in 1 2 3`) are the opposite: they hide real failures, including intermittent bugs in the code itself.',
            '',
            '**Environments as gates.** A GitHub job that names an `environment:` does not start until the environment’s protection rules pass. Rules include required reviewers (one approval from the listed people is enough, and you can prevent the person who triggered the run from approving it), a wait timer and the branches or tags allowed to deploy. Environment secrets are only given to the job after the rules pass. Some of these features depend on the GitHub plan.',
            '',
            '**One deployment at a time.** `concurrency:` with a group per environment allows at most one running job in the group. For deployments keep `cancel-in-progress: false`: cancelling a deployment halfway leaves the environment in an unknown state. By default, a newer pending run replaces an older pending one, which is usually what you want for "deploy the latest approved build".',
            '',
            '**Rollback criteria are written before the deploy.** Decide which signals end a rollout (error rate, latency, a business metric) and by how much they may differ from the previous version, as the SRE workbook’s canarying chapter describes. During an incident nobody should be debating whether a number is bad enough.',
            '',
            '**Schema changes decide whether rollback is possible.** If release 42 renames a column in the same step that deploys the code, rolling back the code leaves old code against a new schema. Expand and contract keeps both versions working: add the new column, deploy code that writes both, backfill, switch reads, and only later remove the old column (see the online schema migration lesson).',
          ].join('\n'),
          production: [
            '**The same ideas in Jenkins.** Jenkins runs pipelines defined in a `Jenkinsfile`. In declarative syntax, `pipeline { agent … stages { stage(\'Build\') { steps { … } } } post { … } }` holds the stages; `when` conditions a stage on a branch; `environment { CREDS = credentials(\'registry\') }` binds stored credentials (a username-password credential also yields `CREDS_USR` and `CREDS_PSW`); `options { timeout(…) disableConcurrentBuilds() }` bounds time and serialises builds; and an `input` step pauses for an approval. The design rules do not change: build once, pass the digest along, gate on tests, serialise deployments, keep credentials short-lived. This lesson teaches Jenkins only by comparison; no lab runs it.',
            '',
            '**Practising it.** Lab 5 of the cloud-platform-lab (`projects/cloud-platform-lab/reference/labs/05-cicd/`) runs locally with Docker, a local registry and kind. A small local runner (the lab’s `labkit/workflow.py`) executes a subset of GitHub Actions syntax, so you can check that a broken test stops publication and that the staging tag and the rendered deployment carry the published digest. It is not GitHub Actions. The lab also asks you to review an unsafe inherited workflow line by line. The repository’s `.github/workflows/lab-cicd-reference.yml`, generated from the lab’s reference pipeline, is meant for GitHub Actions and has not been run on GitHub yet; only a run on GitHub counts as a GitHub Actions run. Finishing the lab is practice, not a certification.',
          ].join('\n'),
        },
        simplifications: [
          'Progressive delivery (canary, blue-green) is covered in the deployment strategies material; this lesson only asks that rollback criteria exist before the rollout.',
        ],
      },
      {
        id: 'worked-promotion',
        type: 'worked-example',
        title: 'Worked example: from rebuild-per-environment to promotion by digest',
        problem:
          'A team’s workflow has three jobs that each run `docker build` from the same commit: one tests, one pushes `:staging`, one pushes `:prod` when someone clicks a button. Restructure it so the tested image is the one that reaches production.',
        assumptions: [
          'The workflow runs on GitHub Actions and the registry accepts short-lived credentials through OIDC.',
          'Production deployment already reads its image reference from a job input.',
        ],
        steps: [
          {
            text: 'Make one `build` job that builds the image once, pushes it tagged with the commit SHA, and outputs the digest the registry returns.',
            why: 'Every later job needs an immutable name for the one artifact; the commit tag is for humans, the digest is for deployment.',
          },
          {
            text: 'Run the tests against that digest in a `test` job with `needs: build`, without `continue-on-error`.',
            why: 'The gate must test the artifact that will ship, and must fail the run when it fails.',
          },
          {
            text: 'Deploy to staging and production with `needs: [build, test]`, each passing `needs.build.outputs.digest` to the deployment, each with its own environment and concurrency group.',
            why: 'Promotion changes where the artifact runs, never what the artifact is. Environments add approvals; concurrency stops two deployments from overlapping.',
            code: {
              language: 'yaml',
              code: code`
                deploy-production:
                  needs: [build, test, deploy-staging]
                  environment: production
                  concurrency:
                    group: deploy-production
                    cancel-in-progress: false
                  permissions:
                    contents: read
                    id-token: write
                  runs-on: ubuntu-latest
                  steps:
                    - run: ./deploy.sh "registry.example/orders@\${DIGEST}"
                      env:
                        DIGEST: \${{ needs.build.outputs.digest }}
              `,
            },
          },
          {
            text: 'Decide what the production job must still check before and after it deploys.',
            why: 'Promotion by digest guarantees what runs; it does not guarantee that it works in production. The checks are the rollback criteria written down in advance: the error rate and latency compared with the previous version for a fixed window, and the expected traffic shape, with an automatic or named-person rollback if they diverge.',
            learnerCompletes: true,
          },
        ],
        result:
          'One build per commit, one digest passed through every job, tests that gate publication and deployment, environments that require approval, deployments that never overlap, and rollback criteria decided before the rollout starts.',
        incorrectApproach: {
          approach: 'Keep the three builds but pin the base image and dependency versions, so each rebuild "should" be identical.',
          whyItFails:
            'Pinning reduces drift but does not prove identity: build tools, timestamps and anything fetched during the build still differ, and nothing checks that the production image equals the tested one. Promoting the digest makes it true by construction.',
        },
      },
      {
        id: 'recall-flaky',
        type: 'recall',
        title: 'Recall: a flaky test in the gate',
        item: { kind: 'question', id: 'infra-delivery-014' },
      },
      {
        id: 'apply-workflow',
        type: 'application',
        title: 'Application: an unsafe triage workflow',
        item: { kind: 'question', id: 'infra-delivery-012' },
      },
      {
        id: 'apply-release',
        type: 'application',
        title: 'Application: review a release pipeline',
        item: { kind: 'question', id: 'infra-delivery-013' },
      },
      {
        id: 'transfer-platform',
        type: 'transfer',
        title: 'Transfer: a delivery path for thirty services',
        item: { kind: 'question', id: 'infra-delivery-008' },
        shift:
          'Instead of fixing one pipeline, you design the path for thirty services owned by different teams, where shared templates, gates and migration rules matter more than any single workflow.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Build once per commit, test the built artifact, and promote it by digest; only configuration differs between environments.',
          'A gate is real only if later jobs depend on it and it cannot pass while failing: check `needs:` and `continue-on-error`.',
          'Give the token the least permissions per job, pin third-party actions to commit SHAs, and pass untrusted context values through environment variables.',
          'Never check out and run pull request code in a `pull_request_target` workflow; prefer OIDC to stored cloud keys.',
          'Quarantine flaky tests and fix them; blind retries hide real failures.',
          'Serialise deployments per environment without cancelling running ones, and write rollback criteria before the rollout.',
          'Keep schema changes expand-then-contract so a code rollback stays possible.',
        ],
      },
    ],
    completion: { attempt: ['recall-flaky', 'apply-workflow', 'apply-release', 'transfer-platform'] },
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'a32200f67dde04ab',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
