import { code, defineLessons } from '../define'

export default defineLessons([
  {
    id: 'terraform-in-practice',
    title: 'Terraform in practice: modules, environments, import and plan review in CI',
    objectives: [
      { concept: 'iac-modules-environments', objective: 'iac-modules-envs' },
      { concept: 'iac-modules-environments', objective: 'iac-import-safety' },
      { concept: 'iac-modules-environments', objective: 'iac-ci-review' },
    ],
    level: 3,
    prerequisites: ['infrastructure-as-code', 'ci-cd-pipelines', 'secrets-management'],
    minutes: 65,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['infrastructure-as-code', 'ci-cd-pipelines', 'secrets-management'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [{ kind: 'question', id: 'infra-delivery-025' }],
      },
      {
        id: 'structure',
        type: 'explanation',
        title: 'Providers, variables, outputs, modules and dependencies',
        depths: {
          refresher: [
            '- Declare providers in `required_providers` with a source and a version constraint; configure them in the root module.',
            '- Variables have a type, an optional default and `validation` blocks; `sensitive` hides a value in output, it does not keep it out of state.',
            '- A module’s resources are private; callers read its outputs as `module.<NAME>.<OUTPUT>`.',
            '- References create dependencies; `depends_on` is for dependencies Terraform cannot see, and is a last resort.',
          ].join('\n'),
          foundational: [
            'The infrastructure as code lesson covered state, plans and drift for a single configuration. Real code is split into reusable modules and applied to several environments, and that is where most of the day-to-day mistakes happen.',
            '',
            '**Providers.** A provider is the plugin that talks to an API (AWS, Google Cloud, Kubernetes). The `terraform { required_providers { … } }` block names its source and a version constraint, and the lock file records the exact version and checksums chosen. Provider configuration (region, credentials) belongs in the root module; a module that needs a second configuration, for example another region, receives it from the caller through the `providers` argument and declares it with `configuration_aliases`.',
            '',
            '**Variables.** A variable declares the inputs of a module: `type`, `description`, an optional `default`, and `validation` blocks whose `condition` must hold or the plan fails with the `error_message`. Validating at the boundary (an environment name from a fixed list, a replica count within a range) catches a typo before anything exists. When the same variable is set in several places, Terraform takes, from highest to lowest precedence, `-var` and `-var-file` options, `*.auto.tfvars` files, `terraform.tfvars`, `TF_VAR_` environment variables, and finally the default.',
            '',
            '**Outputs and modules.** A module is a directory of configuration with inputs (variables) and outputs. The caller sees only the outputs: `module.work_queue.jobs_queue_arn`, never `module.work_queue.aws_sqs_queue.jobs`. Keep the interface small and stable, and pin a module’s version so that environments can adopt a new version one at a time.',
            '',
            '**Dependencies.** Terraform builds a graph from references: if the job queue’s redrive policy refers to `aws_sqs_queue.dead_letter.arn`, Terraform creates the dead-letter queue first and destroys it last. `depends_on` adds an edge Terraform cannot infer, such as an application that needs a permission policy it never references; the documentation calls it a last resort, because it makes plans more conservative (more values unknown until apply).',
          ].join('\n'),
        },
        simplifications: [
          'Examples use the AWS provider for familiarity; the same language applies to any provider.',
          'Expressions and functions are used without being taught; the Terraform language documentation covers them.',
        ],
      },
      {
        id: 'environments',
        type: 'explanation',
        title: 'Environments, remote state and secrets',
        depths: {
          foundational: [
            '**One state per environment.** Each environment applies the same modules with its own variable file and its **own state**, usually in a directory per environment (`envs/staging`, `envs/prod`). A plan for staging then cannot touch production, and a destructive change appears in staging first. Terraform’s CLI workspaces also give separate states from one directory, but the documentation says they are not appropriate when deployments need separate credentials and access controls, which production does.',
            '',
            '**Remote state with locking.** State on a laptop is lost, unshared and unlocked. A remote backend stores it centrally; the S3 backend, for example, locks with a lock file next to the state when `use_lockfile = true` (its older DynamoDB-based locking is deprecated), encrypts with `encrypt` and an optional KMS key, and its documentation strongly recommends enabling versioning on the bucket so a damaged state can be recovered. Only the pipeline’s role should be able to write it.',
            '',
            '**Sensitive values are in the state.** `sensitive = true` on a variable or output hides the value in plan and apply output. Terraform still stores it in plain text in the state and in saved plan files, and `terraform output -json` prints it. Treat state and plan files as secrets: encrypted, access-controlled and audited. Newer versions can keep some values out entirely: ephemeral variables and outputs (Terraform 1.10 and later) and write-only arguments (1.11 and later, where the provider supports them) are never persisted. The best source for a database password is a secret manager the application reads at run time.',
          ].join('\n'),
        },
        simplifications: [
          'Other backends (Google Cloud Storage, Azure Blob Storage, HCP Terraform) differ in configuration, not in purpose.',
        ],
      },
      {
        id: 'adopt-refactor',
        type: 'explanation',
        title: 'Import, moved blocks and protecting what holds data',
        depths: {
          foundational: [
            '**Import.** A resource created by hand is invisible to Terraform until imported. An `import` block (Terraform 1.5 and later) names the address it should land at (`to`) and the provider’s identifier (`id`); the plan then shows "to import" for it, and `-generate-config-out` can draft configuration for resources you have not written yet. The import is applied with the rest of the plan, so if the configuration disagrees with the real resource, the same apply also changes it. Iterate until the plan shows only imports.',
            '',
            '**Moved blocks.** Terraform tracks objects by address. Renaming a resource, moving it into a module or converting it to `for_each` changes the address, and without help Terraform plans to destroy the old object and create a new one. A `moved` block (Terraform 1.1 and later) records `from` and `to`; Terraform updates the state before planning, and the plan shows a move instead of a replacement. Keep historical `moved` blocks in shared modules so callers that upgrade later still move instead of replacing. `terraform state mv` does the same imperatively, outside the reviewed plan.',
            '',
            '**Protecting stateful resources.** `lifecycle { prevent_destroy = true }` makes Terraform reject any plan that destroys the resource; it lives in configuration, so deleting the block deletes the protection. Combine it with the provider’s own deletion protection, final snapshots and tested restores. A migration of a stateful resource is safe when the plan you are about to apply shows no delete for it, and you have read that in the plan, not assumed it.',
          ].join('\n'),
          mechanism: [
            '**Plans as data.** `terraform plan -out=tfplan -input=false` saves a plan; `terraform show -json tfplan` renders it in a documented, versioned JSON format. Check `format_version` and reject an unknown major version. Each entry in `resource_changes` has the `address`, `type`, a `previous_address` when the object was moved, an `importing` object for imports, and `change.actions`. When a replacement is planned, `action_reason` says why (for example `replace_because_cannot_update` or `replace_by_request`).',
            '',
            '**The pipeline.** Plan on every pull request and post the plan for review; check the JSON automatically; apply only the saved, approved plan in a later job. A saved plan contains the configuration and state values, including sensitive ones, so it is a secret artifact. Applying one plan invalidates other saved plans for the same state, so produce one plan at a time per environment. The documentation also expects the apply to run with the same provider versions as the plan.',
          ].join('\n'),
        },
        simplifications: [
          'Removing a resource from state without destroying it, and splitting one state into several, are left out.',
        ],
      },
      {
        id: 'actions-table',
        type: 'diagram',
        title: 'Plan actions in text and in JSON',
        purpose:
          'Look at the two replacement rows. Both contain "delete", in different positions, so a policy that compares the whole array with ["delete"] misses them; the documentation says to look for "delete" in the array.',
        exhibit: {
          id: 'actions',
          kind: 'table',
          title: 'Plan symbols and change.actions in terraform show -json',
          columns: ['Plan symbol', 'change.actions', 'Meaning', 'For a database'],
          rows: [
            ['(none shown)', '["no-op"]', 'nothing to do (also the case for a pure move)', 'safe'],
            ['+', '["create"]', 'create a new object', 'new, empty database'],
            ['<=', '["read"]', 'read a data source during apply', 'not a change to the database'],
            ['~', '["update"]', 'update in place', 'same data; may restart'],
            ['-/+', '["delete", "create"]', 'replace: destroy, then create', 'data gone unless restored'],
            ['+/-', '["create", "delete"]', 'replace with create_before_destroy', 'new empty database, then the old one is destroyed'],
            ['-', '["delete"]', 'destroy', 'data gone unless a snapshot survives'],
          ],
          caption: 'The actions arrays are as listed in Terraform’s JSON output format documentation, read on 2026-12-14.',
        },
        alt: 'A table mapping plan symbols to JSON action arrays. No-op means nothing to do, including a pure move. Plus is create, a new empty database. Read is a data source read. Tilde is update in place, keeping data but possibly restarting. Minus slash plus is delete then create, and plus slash minus is create then delete; both are replacements that leave a new empty database. Minus is delete. Both replacement arrays and the delete array contain the word delete, which is what a policy should check for.',
      },
      {
        id: 'worked-for-each',
        type: 'worked-example',
        title: 'Worked example: converting queues to for_each without replacing them',
        problem:
          'A configuration declares three queues as separate resources (`aws_sqs_queue.orders`, `.invoices`, `.refunds`). A pull request replaces them with one resource using `for_each` over a set of names. The first plan wants to destroy three queues and create three. Make the change safe and prove it from the JSON plan.',
        assumptions: [
          'The queues hold messages in production; destroying one loses them.',
          'CI saves the plan and can run a script over its JSON rendering.',
        ],
        steps: [
          {
            text: 'Read the first plan: each old address is destroyed because it is no longer in the configuration, and each `aws_sqs_queue.this["…"]` is created.',
            why: 'The names of the queues did not change, but their addresses did, and Terraform tracks objects by address.',
          },
          {
            text: 'Add one `moved` block per queue, from the old address to the new instance key.',
            why: 'Moved blocks may point at an instance of a resource with `for_each`, so each existing queue keeps its identity under the new address.',
            code: {
              language: 'plaintext',
              code: code`
                moved {
                  from = aws_sqs_queue.orders
                  to   = aws_sqs_queue.this["orders"]
                }
                # the same for invoices and refunds
              `,
            },
          },
          {
            text: 'Plan again with `-out=tfplan`, render it with `terraform show -json tfplan`, and look at the three queue entries in `resource_changes`.',
            why: 'Reading the data is the proof; a reviewer scrolling a long text plan can miss one line.',
            code: {
              language: 'json',
              code: code`
                {
                  "address": "aws_sqs_queue.this[\"orders\"]",
                  "previous_address": "aws_sqs_queue.orders",
                  "type": "aws_sqs_queue",
                  "change": { "actions": ["no-op"] }
                }
              `,
            },
            state: 'Excerpt constructed for this lesson in the documented format; real entries carry more fields.',
          },
          {
            text: 'Write the rule the CI check should apply to these entries, and what it should do if one of them showed `["update"]`.',
            why: 'For every queue, `previous_address` must be set and `"delete"` must not appear in `actions`; any delete or replacement of a protected type fails the job. An `["update"]` next to a move is allowed by the rule but must be read by a person: it means the new resource block differs from the old one (for example a changed attribute in the `for_each` body), and the refactor should ideally be split from any behaviour change.',
            learnerCompletes: true,
          },
          {
            text: 'Apply the saved plan from the pipeline, and keep the `moved` blocks if the configuration is a shared module.',
            why: 'Other callers of the module will meet the same address change when they upgrade; the blocks make their plans move instead of replace.',
          },
        ],
        result:
          'Three moves and no create or destroy in the applied plan, checked mechanically from the JSON, with the moved blocks kept for other callers.',
        incorrectApproach: {
          approach: 'Apply the first plan quickly at a quiet time, because the new queues will have the same names and consumers will reconnect.',
          whyItFails:
            'Destroying a queue deletes the messages in it, and consumers and producers see errors between the destroy and the create. Matching names do not make the objects the same.',
        },
      },
      {
        id: 'lab-map',
        type: 'diagram',
        title: 'What the lab practises and what it stands for',
        purpose:
          'Each row pairs a step in the local lab with the cloud situation it rehearses. The mechanics carry over; the resources, and the cost of a mistake, do not.',
        exhibit: {
          id: 'lab',
          kind: 'table',
          title: 'Lab 6 (Terraform against kind) and its cloud equivalents',
          columns: ['Lab step', 'What it practises', 'Cloud equivalent'],
          rows: [
            ['Validate kube_context equals kind-sba-lab', 'variable validation guarding the target', 'refuse any account or project ID other than the environment’s own'],
            ['Import the hand-made namespace', 'import block, plan showing an import', 'adopting a VPC, database or bucket created in the console'],
            ['Review two change files', 'reading a plan for updates and replacements', 'catching a replacement of a database or a load balancer before apply'],
            ['prevent_destroy on the volume claim', 'a plan refused before anything is destroyed', 'prevent_destroy plus provider deletion protection on a database'],
            ['Scale by hand, then plan -detailed-exitcode', 'drift detection; exit code 2 means changes', 'a scheduled drift check that alerts on exit code 2'],
            ['terraform state pull after setting db_password', 'a sensitive value in plain text in state', 'state in an encrypted, access-controlled backend'],
            ['Plan with -lock-timeout while an apply holds the lock', 'the state lock stopping a second writer', 'remote locking (use_lockfile in the S3 backend)'],
          ],
          caption: 'Lab steps from projects/cloud-platform-lab/reference/labs/06-terraform/README.md; the lab uses a local backend and has not been run yet.',
        },
        alt: 'A table of seven lab steps and their cloud equivalents. Validating that the kube context is kind-sba-lab stands for refusing the wrong account. Importing the hand-made namespace stands for adopting console-created resources. Reviewing two change files stands for catching a replacement before apply. Prevent_destroy on the volume claim stands for protecting a database. Scaling by hand and planning with the detailed exit code stands for a scheduled drift check. Pulling the state after setting the password shows that sensitive values are stored in state. A plan with a lock timeout, run while an apply waits at its prompt, shows state locking.',
      },
      {
        id: 'lab-note',
        type: 'explanation',
        title: 'About the lab',
        depths: {
          production: [
            'Lab 6 of the cloud-platform-lab (`projects/cloud-platform-lab/reference/labs/06-terraform/`) uses only the `hashicorp/kubernetes` provider against the local kind cluster, with dev and staging as two namespaces and one working copy, and therefore one state, per environment. It refuses any other kube context, so it cannot reach a real cluster, and it uses no cloud account. It uses a local backend, so remote state is taught here and not practised there; workspaces and moved blocks are not practised in the lab either. The lab has not been run yet, so this lesson states what each step is designed to show, not what it printed. A single-node kind cluster is neither highly available nor a model of cloud failure, and finishing the lab is practice, not a certification.',
          ].join('\n'),
        },
      },
      {
        id: 'apply-refactor',
        type: 'application',
        title: 'Application: a refactor that destroys a database',
        item: { kind: 'question', id: 'infra-delivery-026' },
      },
      {
        id: 'apply-adoption',
        type: 'application',
        title: 'Application: bring a hand-built estate under Terraform',
        item: { kind: 'question', id: 'infra-delivery-027' },
      },
      {
        id: 'transfer-policy',
        type: 'transfer',
        title: 'Transfer: a policy check that lets a replacement through',
        item: { kind: 'question', id: 'infra-delivery-028' },
        shift:
          'Instead of reading one plan as a reviewer, you review the program that reads every plan, where a wrong comparison silently approves what you would have stopped.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Validate inputs at the module boundary, reference resources instead of copying identifiers, and expose only the outputs callers need.',
          'One state per environment, in a remote backend with locking, encryption, versioning and narrow access; workspaces are not a substitute when credentials must differ.',
          '`sensitive` hides values in output only; state and saved plans hold them in plain text, so treat both as secrets.',
          'Adopt existing resources with import blocks and iterate until the plan shows only imports.',
          'Record renames and moves with moved blocks; without them a new address means destroy and create.',
          'Protect stateful resources with prevent_destroy and provider deletion protection, and prove a migration is safe from the plan.',
          'In CI, check the JSON plan: reject unknown major formats and block any protected resource whose actions contain "delete".',
        ],
      },
    ],
    completion: { attempt: ['apply-refactor', 'apply-adoption', 'transfer-policy'] },
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'effddcc571871216',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
