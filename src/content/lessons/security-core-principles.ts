import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-core-principles',
    title: 'Security principles: CIA, least privilege and threat models',
    objectives: [
      { concept: 'security-principles', objective: 'sp-cia' },
      { concept: 'security-principles', objective: 'sp-least-privilege' },
      { concept: 'security-principles', objective: 'sp-threat-model' },
    ],
    level: 2,
    prerequisites: ['authentication-and-authorization'],
    minutes: 30,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['authentication-and-authorization'],
      },
      {
        id: 'cia',
        type: 'explanation',
        title: 'Three goals: confidentiality, integrity, availability',
        depths: {
          refresher: [
            '- **Confidentiality**: only authorised parties can read information.',
            '- **Integrity**: information is not modified or destroyed improperly (and its origin can be trusted).',
            '- **Availability**: authorised users get timely and reliable access.',
            '- Name the property a failure breaks first; it tells you which controls to reach for.',
          ].join('\n'),
          foundational: [
            'Almost every security requirement can be expressed as one of three goals. NIST defines them (from US federal law) as **confidentiality**, preserving authorised restrictions on access and disclosure; **integrity**, guarding against improper modification or destruction, which includes authenticity and non-repudiation; and **availability**, ensuring timely and reliable access to and use of information.',
            '',
            'The classification matters because the goals need different controls:',
            '',
            '- Confidentiality: access control and encryption (TLS in transit, authenticated encryption at rest).',
            '- Integrity: TLS, MACs and digital signatures, constraints and validation, audit trails, backups with checksums.',
            '- Availability: capacity planning, rate limiting, redundancy, timeouts and backups that are tested.',
            '',
            'Example: a leaked customer table is a confidentiality failure; a price altered by a malicious request is an integrity failure even if nobody read anything; a request flood that exhausts the database is an availability failure.',
            '',
            '**Common misconceptions.** Security is not only about secrets: unencrypted but signed data is intact, and encrypted but unauthenticated data can be altered. Availability is not just an operations concern: denial of service is an attack. And the goals trade off against each other (a lost encryption key is a loss of availability).',
          ].join('\n'),
        },
      },
      {
        id: 'least-privilege',
        type: 'explanation',
        title: 'Least privilege and blast radius',
        depths: {
          refresher: [
            '- Give each user, job, service and credential only the permissions its task needs, for only as long as needed.',
            '- Least privilege does not prevent a bug; it limits what the bug or a stolen credential can do (the **blast radius**).',
            '- Compare permissions held with permissions used, and remove the difference.',
          ].join('\n'),
          foundational: [
            'NIST describes **least privilege** as restricting the access privileges of users, and of processes acting for them, to the minimum necessary to accomplish assigned tasks. OWASP applies it to authorization: users receive only the minimum privileges needed for their job, access is denied by default, permission is checked on every request and permissions are reviewed periodically because they creep upward.',
            '',
            'It applies at every layer: database roles, cloud roles, API token scopes, file system access, network egress and CI pipelines. The practical test is the same each time: list what the component *can* do, list what it *does* do, and close the gap.',
            '',
            'Example: a nightly report job reads two tables but connects with the application’s owner account. If the job is compromised, or its query is injectable, the attacker can modify or drop any table. A dedicated role with `SELECT` on those two tables turns the same bug into a read of two tables.',
            '',
            '**Common misconceptions.** Storing a password safely (in a secrets manager) is not least privilege; it protects the credential but not what the credential can do. Least privilege is also not only for people: jobs, services and pipelines are where credentials are most often far broader than needed.',
          ].join('\n'),
          production: [
            '- One identity per workload; never share a credential between services.',
            '- Prefer temporary, short-lived credentials over long-lived keys.',
            '- Separate the account that runs migrations from the one that serves requests.',
            '- Review grants on a schedule and against audit logs; remove unused ones.',
          ].join('\n'),
        },
      },
      {
        id: 'threat-model',
        type: 'explanation',
        title: 'Threat modelling: model first, then ask what can go wrong',
        depths: {
          refresher: [
            '- Four questions: What are we working on? What can go wrong? What are we going to do about it? Did we do a good enough job?',
            '- The model shows components, data stores, external parties, data flows and **trust boundaries**.',
            '- Apply a technique such as STRIDE at each boundary crossing, then choose mitigations and check them.',
          ].join('\n'),
          foundational: [
            '**Threat modelling** finds design-level security problems before they are built. The OWASP Threat Modeling Cheat Sheet organises it around four questions: what are we working on, what can go wrong, what are we going to do about it, and did we do a good enough job.',
            '',
            'The first question yields a **model**, usually a data flow diagram: processes, data stores, external entities, the flows between them, and the **trust boundaries**, the lines where data passes between different levels of trust (browser to server, partner to your API, service to database). OWASP notes that boundaries often represent possible attack points.',
            '',
            'The second question uses a prompt such as **STRIDE**: spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege. Each is a violation of a desirable property (authentication, integrity, accountability, confidentiality, availability, authorization), so STRIDE connects directly to the goals above. The third picks mitigations, and the fourth checks whether they work and whether the model is still current.',
            '',
            'Example: for a "bulk export to a partner" feature, the model shows the export job, the data store and the partner as separate parties. At the partner boundary you ask: can someone impersonate the partner (spoofing)? Can an export contain more records than the partner may see (information disclosure)? Can a request trigger a huge export repeatedly (denial of service)?',
            '',
            '**Common misconceptions.** Threat modelling is not running a scanner on finished code, which finds implementation flaws, not design flaws. It is not a list of mitigations written before the system is drawn. And it is not the security team’s private activity: the people who know the system draw it.',
          ].join('\n'),
        },
        simplifications: [
          'Only STRIDE is shown; other techniques (attack trees, OCTAVE and others) are not covered.',
          'Risk ranking of threats is mentioned only as part of choosing mitigations.',
        ],
      },
      {
        id: 'export-model',
        type: 'diagram',
        title: 'The bulk export, with its trust boundaries',
        purpose:
          'Notice that the interesting questions sit on the flows that cross a trust boundary, not inside a single component.',
        exhibit: {
          id: 'export-flows',
          kind: 'table',
          title: 'Data flows of the partner bulk export, with the question each crossing raises',
          columns: ['Flow', 'Crosses a boundary?', 'Question to ask (STRIDE)'],
          rows: [
            [
              'Operator triggers export in admin UI',
              'Yes: browser to server',
              'Spoofing: who is allowed to start it? Elevation of privilege: can a normal user?',
            ],
            [
              'Export job reads records from the database',
              'Yes: service to data store',
              'Information disclosure: does the job hold more rights than it needs?',
            ],
            [
              'Job writes the export file to storage the partner can reach',
              'Yes: your system to storage shared with a third party',
              'Tampering and information disclosure: who can read or replace the file, and is it protected at rest and in transit?',
            ],
            [
              'Partner downloads the file',
              'Yes: internet to your system',
              'Spoofing: how does the partner authenticate? Denial of service: how often may it download?',
            ],
          ],
          caption: 'A simplified model: one process, one store, one external party.',
        },
        alt: 'A table of four data flows in a partner bulk export feature. For each flow it says that it crosses a trust boundary and gives a security question: who may trigger the export, whether the job has more database rights than it needs, who can read or replace the export file in the storage the partner can reach, and how the partner authenticates and is rate limited when it downloads.',
      },
      {
        id: 'worked-job-privilege',
        type: 'worked-example',
        title: 'Worked example: shrinking the nightly job',
        problem:
          'A nightly job reads the `orders` and `customers` tables to write a CSV report. It connects to the production database as `app_owner`, the account that also runs migrations. Reduce the damage a compromise of the job could do.',
        assumptions: ['PostgreSQL-style roles and grants.', 'The job needs no write access to anything.'],
        steps: [
          {
            text: 'List what the credential can do: read, insert, update, delete and drop on every table and create objects.',
            why: 'Least privilege starts from what is held, not from what is wanted.',
            state: 'held: everything the owner can do',
          },
          {
            text: 'List what the job uses: read two tables.',
            why: 'The gap between held and used is the unnecessary blast radius.',
            state: 'used: SELECT on orders, customers',
          },
          {
            text: 'Create a role `report_job` with only `SELECT` on those two tables and give the job its credential.',
            why: 'The credential now matches the task, so a bug or compromise in the job cannot modify or drop data.',
            learnerCompletes: true,
            state: 'held = used',
          },
        ],
        result:
          'The job holds read access to two tables. Compromising it exposes those tables, which is a confidentiality risk to handle by other means, but data can no longer be modified or dropped through this credential.',
        incorrectApproach: {
          approach: 'Move the `app_owner` password into a secrets manager and call the job least-privilege.',
          whyItFails:
            'The password is better protected, but the job still holds far more power than it needs. Storing a credential safely and limiting what it can do are two different controls.',
        },
      },
      {
        id: 'recall-cia',
        type: 'recall',
        title: 'Recall: which property is lost',
        item: { kind: 'question', id: 'security-crypto-009' },
      },
      {
        id: 'apply-least-privilege',
        type: 'application',
        title: 'Application: privileges for a report job',
        item: { kind: 'question', id: 'security-identity-009' },
      },
      {
        id: 'transfer-upload-pipeline',
        type: 'transfer',
        title: 'Transfer: threat-modelling an upload pipeline',
        item: { kind: 'question', id: 'security-attacks-009' },
        shift:
          'The feature is no longer the export you modelled: files now come in from untrusted sellers, so the attacker controls the input and you must follow the data through several components.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Name the property a failure breaks: confidentiality, integrity or availability. The controls differ.',
          'Least privilege limits the blast radius of a bug or leaked credential; it is about the size of the permission, not how the credential is stored.',
          'Threat modelling starts with a model of components, flows and trust boundaries, then asks what can go wrong at each boundary, then chooses and checks mitigations.',
          'STRIDE gives six prompts, each linked to a security property.',
        ],
      },
    ],
    completion: { attempt: ['recall-cia', 'apply-least-privilege', 'transfer-upload-pipeline'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      fingerprint: '02a438628e2d5db0',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against the NIST glossary, 44 USC 3552, OWASP Threat Modeling and Authorization cheat sheets. Not verified: STRIDE property names beyond OWASP, the export example as a realistic design. Diagram is a table with a full text alternative.',
    },
  },
])
