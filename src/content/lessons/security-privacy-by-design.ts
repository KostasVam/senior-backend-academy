import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-privacy-by-design',
    title: 'Privacy by design: the Academy\'s cloud sync as a worked example',
    objectives: [
      { concept: 'privacy-by-design', objective: 'pd-minimise' },
      { concept: 'privacy-by-design', objective: 'pd-deletion' },
      { concept: 'privacy-by-design', objective: 'pd-readers' },
      { concept: 'privacy-by-design', objective: 'pd-region' },
    ],
    level: 3,
    prerequisites: ['security-principles', 'encryption-and-signatures'],
    minutes: 45,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['security-principles', 'encryption-and-signatures'],
      },
      {
        id: 'personal-data-liability',
        type: 'explanation',
        title: 'Personal data is a liability to keep small',
        depths: {
          refresher: [
            '- **Personal data** is any information relating to an identified or identifiable person (GDPR Article 4(1), used here only as a definition): names and e-mail addresses, but also account ids, free text and study history linked to an account.',
            '- **Minimise**: collect a field only for a stated purpose; keep device-only data on the device; log ids, not e-mail addresses.',
            '- **Map every copy**: primary store, replicas, caches, events, indexes, analytics, backups, logs, vendors, other devices, exports.',
            '- **Delete from each copy** with a known delay. Backups are normally not edited: they expire, and deletions are re-applied after a restore.',
            '- **Who can read it**: encryption in transit (TLS) and at rest protect against eavesdroppers and stolen disks; the operator and every service that decrypts can still read. Only end-to-end encryption, with keys the operator never holds, changes that.',
            '- **A region is not compliance**: it decides where data is stored, not whether it is minimal, kept only as long as needed, or deleted on request.',
          ].join('\n'),
          foundational: [
            'Security asks who can read or change data. Privacy adds questions that apply even when nobody breaks in: should this data exist at all, how long should it live, where are its copies, and who can read it legitimately. The cheapest privacy control is a field that was never collected.',
            '',
            '**Definitions, not legal advice.** The GDPR defines personal data as any information relating to an identified or identifiable natural person (Article 4(1)), and states principles such as data minimisation (adequate, relevant and limited to what is necessary for the purpose, Article 5(1)(c)) and storage limitation (kept in identifiable form no longer than necessary, Article 5(1)(e)). This lesson uses those definitions because they are precise. Whether a particular service complies with any law is a legal assessment, and nothing in this lesson claims that the Academy or any example does.',
            '',
            '**Minimisation in practice.** For each field, write down the purpose. If there is none, do not collect it. Keep data that only matters on one device on that device. Keep personal data out of logs and events, where an id serves the same purpose: logs and events are copied widely, kept long and hard to purge.',
            '',
            '**Deletion across copies.** Data spreads: replicas, caches, message topics, search indexes, analytics exports, backups, logs, third-party tools, other devices, files users downloaded. Deletion needs a method for each copy and an honest statement of the delay. Backups are usually immutable, so the data ages out with the backup retention, and a list of deletions is re-applied after any restore so that deleted data does not come back.',
            '',
            '**Who can read it.** TLS protects data between client and server; storage encryption protects disks and backups from someone who steals them. Neither stops the operator of the service, or any process that holds the keys, from reading the data. End-to-end encryption means the data is encrypted on the user\'s device with keys the server never has; it also means the server cannot search, merge or validate the content. Describing transport or storage encryption as end-to-end is a false claim.',
            '',
            '**Region versus compliance.** Choosing a hosting region decides where the data is stored. It does not decide whether a purpose exists, whether data is minimal, how long it is kept, who can access it, or what the contracts with processors say. A region can be a sensible preference; it is not a compliance argument.',
          ].join('\n'),
        },
        simplifications: [
          'Legal bases, data subject rights other than deletion, and international transfer rules are not taught; the GDPR is cited only for definitions.',
          'Anonymisation and pseudonymisation are mentioned only through the use of ids in place of personal data.',
        ],
      },
      {
        id: 'sync-data-map',
        type: 'diagram',
        title: 'Where a learner\'s data lives when cloud sync is on',
        purpose:
          'Notice that the deletion the application performs reaches the account, the progress, its backups and the operation records, but not copies on other devices, files the learner exported, or logs and backups the provider keeps, and that the documents say so for the first two and do not describe the provider\'s retention.',
        exhibit: {
          id: 'sync-copies',
          kind: 'table',
          title: 'Copies of a learner\'s data in the optional sync, from the public design documents',
          columns: ['Copy', 'What it holds', 'Who can read it', 'How it is deleted', 'Delay'],
          rows: [
            ['Account profile in this browser (IndexedDB)', 'Progress: attempts, notes, sessions, workspaces, stories, shared settings', 'Anyone using the same unlocked browser profile', '"Remove from this device", or sign-out with removal', 'Immediate, per device'],
            ['Browser local storage', 'Session tokens, PKCE verifier, the list of local profiles; theme and last-export date never leave the device', 'Script on the site\'s origin; anyone using the browser profile', 'Sign-out; removing the profile', 'Immediate, per device'],
            ['Supabase Auth user', 'What GitHub reports to identify the account, such as id, user name, e-mail address and avatar', 'The provider and the project owner', 'Delete account', 'Immediate for the record the application deletes'],
            ['Cloud progress row', 'The latest synced snapshot', 'The learner\'s account (row-level security); the provider and the project owner', 'Reset or delete cloud progress; delete account', 'Immediate'],
            ['Application backups', 'Up to 7 earlier versions, at most 30 days old, in the same database', 'As for the progress row', 'Deleted together with cloud progress or the account; otherwise pruned', 'Immediate on deletion; at most 30 days otherwise'],
            ['Operation records', 'Records that make retries safe', 'The provider and the project owner', 'Delete account', 'Immediate'],
            ['Provider-held logs and backups', 'Request and authentication logs the provider keeps, which may hold an account id, e-mail or IP address; provider backups on plans that include them (the documents say the free plan includes none)', 'The provider; the project owner through the provider\'s tools', 'Under the provider\'s control, not the application\'s', 'The provider\'s retention, which the documents do not describe'],
            ['Other devices and exported files', 'Local copies and downloaded exports', 'Whoever holds the device or file', 'By the learner, on each device or file', 'Outside the service\'s reach'],
          ],
          caption: 'From docs/PRIVACY.md, docs/SYNC_ARCHITECTURE.md and docs/SYNC_THREAT_MODEL.md (deletion operations, backups, retention, who can read data). The provider row is an inference from how hosted services work; its contents and retention were not verified. The documents make no claim of compliance with any law.',
        },
        alt: 'A table of seven copies. The account profile in the browser holds progress, readable by anyone using the same browser profile, deleted per device. Browser local storage holds session tokens, the PKCE verifier and the profile list, while theme and last-export date never leave the device. The Supabase Auth user holds what GitHub reports, such as id, user name, e-mail and avatar, readable by the provider and the project owner, deleted with the account. The cloud progress row is readable by the learner\'s account through row-level security and by the provider and the project owner, deleted by reset, delete or account deletion. Application backups, up to seven versions and thirty days, are deleted with the progress or account and otherwise pruned. Operation records are deleted with the account. Other devices and exported files are outside the service\'s reach and are deleted by the learner. Logs and any backups the provider keeps are under the provider\'s control and retention, which the documents do not describe.',
      },
      {
        id: 'worked-sync-privacy',
        type: 'worked-example',
        title: 'Worked example: privacy decisions in the optional cloud sync',
        problem:
          'Read the Academy\'s optional cloud sync as a privacy design: what it collects and why, every copy of a learner\'s data, how each is deleted, who can read the data, and what the documents claim and do not claim.',
        assumptions: [
          'Sources: docs/PRIVACY.md, docs/SYNC_ARCHITECTURE.md, docs/SYNC_THREAT_MODEL.md and docs/CLOUD_SYNC_SETUP.md. Only what they state is used; no configuration or private data is needed.',
          'The documents describe the software and say they are not a legal document and make no claim of compliance with any law.',
          'Sync is optional, off by default, and available only where the person running a copy of the site has set it up.',
        ],
        steps: [
          {
            text: 'Start from the default: without an account, progress stays in the browser\'s IndexedDB, the site requests files only from its own address, there is no analytics or third-party script, and Code Lab code is never sent anywhere.',
            why: 'The strongest minimisation is not collecting. Making the cloud an explicit opt-in means most learners create no server-side personal data at all.',
          },
          {
            text: 'List what sync collects and why: the learner\'s progress (to sync it), and what GitHub reports to identify the account (to know whose progress it is). The sign-in asks GitHub only who the learner is, with no extra permissions. Theme and last-export date stay on the device, and new settings start device-specific.',
            why: 'Each field has a purpose, and data with no cross-device purpose stays local. Defaulting new settings to device-only means a future feature has to decide to upload data rather than doing it by accident.',
          },
          {
            text: 'Map the copies: the account profile in each browser, browser local storage, the Auth user, the progress row, up to 7 application backups for at most 30 days, operation records, copies on other devices or in exported files, and logs and any backups the provider keeps.',
            why: 'Deletion is designed per copy. Writing the copies down is what reveals the ones the application cannot reach: other devices, exported files, and what the provider keeps under its own retention.',
            state: 'Result: the table in the previous segment.',
          },
          {
            text: 'Match each copy with its deletion path: reset or delete cloud progress; delete the account, which removes the Auth user and cascades to progress, backups and operation records; remove the local copy per device. Restoring an application backup never brings back data removed by a privacy deletion, because those operations delete the application-managed backups too. The documents note that the free plan includes no provider backups; on a plan that does, those copies follow the provider\'s retention, not the application\'s deletion. Revoking the Academy\'s access in GitHub\'s settings is separate.',
            why: 'Backups here are application-managed rows in the same database, so they can be deleted with the account instead of only ageing out. The documents also say plainly that they are not an independent off-site recovery system.',
          },
          {
            text: 'State who can read the data: the learner\'s own account, enforced by row-level security; the site\'s operator, as database administrator, could technically read it; and the threat model adds that the provider and the project owner can read synced data. The connection uses HTTPS, and the progress is **not** end-to-end encrypted, so learners are asked not to put secrets or personal information in notes.',
            why: 'Transport and provider storage encryption keep out neither the operator nor the provider. The design says so instead of implying more, and turns the limitation into advice to the learner. The privacy notice names the operator but not the provider, a gap worth raising with the owner of that document.',
          },
          {
            text: 'The setup guide lets the operator pick an EU region "if you prefer data in the EU". Someone proposes adding "GDPR compliant" to the privacy notice because the project is in Frankfurt. What do you answer?',
            why: 'Region and compliance are often conflated; the answer must separate where data is stored from the obligations a region does not address.',
            learnerCompletes: true,
            state:
              'Answer: no. The setup guide states that choosing a region is not a compliance claim and that the Academy makes none, and the privacy notice says it makes no claim of compliance with any law. A region decides where the data is stored. It says nothing about purpose, minimisation, retention, access by the operator, or the terms with the provider; whether a particular deployment complies is a legal assessment for whoever runs it. The accurate statement is the one the documents already make: where the data is, who can read it, how long it is kept and how to delete it.',
          },
        ],
        result:
          'The sync minimises by default (off, opt-in per profile, device-only settings), documents every copy the application manages with a deletion path that includes its backups, states that the data is not end-to-end encrypted, and makes no compliance claim. Its remaining gaps: copies on other devices and exported files are outside the service\'s reach, the provider and the project owner can read synced data, and logs and any backups the provider keeps follow the provider\'s retention, which the documents do not describe.',
        incorrectApproach: {
          approach: 'Describe the sync as private because it uses HTTPS and an EU region, delete only the progress row when a learner asks, and keep backups "for safety".',
          whyItFails:
            'HTTPS protects the connection, not the data from the operator; a region is a location, not a guarantee. Deleting only the progress row leaves the Auth user, up to seven backups and the operation records, and a later restore could bring the data back. The design avoids these mistakes by stating that the data is not end-to-end encrypted, deleting its backups with the account and making no compliance claim.',
        },
        next: { kind: 'question', id: 'security-crypto-014' },
      },
      {
        id: 'apply-deletion',
        type: 'application',
        title: 'Application: a deletion request across every copy',
        item: { kind: 'question', id: 'security-crypto-014' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'The cheapest privacy control is data you never collect; give every field a purpose and keep device-only data on the device.',
          'Map every copy, including backups, logs, events, vendors, other devices and exports, before designing deletion.',
          'Delete from each copy with a stated delay, and re-apply deletions after any restore.',
          'Transport and storage encryption are not end-to-end encryption: say who can read the data, including the operator.',
          'A hosting region is a location, not compliance; leave compliance claims to a legal assessment.',
          'Tell users plainly what is collected, who can read it, how long it is kept and how to delete it.',
        ],
      },
    ],
    completion: { attempt: ['apply-deletion'] },
    resources: [
      { kind: 'lesson', id: 'security-threat-model-cloud-sync' },
      { kind: 'lesson', id: 'web-state-configuration-and-logging' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: '20a5b5d84c1bbe7d',
    },
  },
])
