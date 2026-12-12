import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-threat-model-cloud-sync',
    title: 'A ranked threat model: the Academy\'s optional cloud sync',
    objectives: [
      { concept: 'security-principles', objective: 'sp-threat-model' },
      { concept: 'security-principles', objective: 'sp-threat-rank' },
    ],
    level: 3,
    prerequisites: ['authentication-and-authorization', 'oauth-and-openid-connect'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['security-principles', 'authentication-and-authorization', 'oauth-and-openid-connect'],
      },
      {
        id: 'rank-and-dispose',
        type: 'explanation',
        title: 'From a list of threats to a ranked plan',
        depths: {
          refresher: [
            '- Four questions (OWASP): what are we working on, what can go wrong, what are we going to do about it, did we do a good enough job.',
            '- **Model first**: components, data flows, assets, and **trust boundaries**, where data or control crosses between levels of trust.',
            '- **What can go wrong**: walk each boundary with STRIDE (spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege) as a prompt.',
            '- **Rank** each threat by likelihood and impact, and write the reason down. Rank by the risk that remains with the controls you actually have, and say so.',
            '- **Disposition** for every threat: eliminate (remove the feature or flow), mitigate (with a control and a check), transfer, accept (with an owner and a reason), or detect. A model with no accepted risk was probably not looked at hard enough.',
            '- **Check**: every mitigation becomes a test, a probe or a review item; every accepted risk gets a review date.',
          ].join('\n'),
          foundational: [
            'The core principles lesson introduced the four questions, trust boundaries and STRIDE. This lesson adds the two steps that turn a list of threats into decisions: **ranking** and **disposition**.',
            '',
            '**Ranking.** A team cannot fix everything at once, and a list in no order invites fixing the easiest items first. For each threat, estimate **likelihood** (who can attempt it, what they need: nothing, an account, a stolen token, physical access) and **impact** (whose data or which service, how much, reversible or not). A coarse scale such as low, medium and high is enough, provided the reason is written next to it, because the reason is what a reviewer can disagree with. State whether you rank the inherent risk or the residual risk after existing controls; this lesson ranks residual risk, because that is what decides the next piece of work.',
            '',
            '**Disposition.** The OWASP Threat Modeling Cheat Sheet lists the ways to respond to a threat: mitigate it, eliminate it by removing the feature or flow, transfer it to another party, or accept it. Detection belongs with them in practice: where prevention is weak, an alert shortens the time to respond. Each disposition needs something concrete. A mitigation names its control and the check that proves it works; an acceptance names an owner, a reason and when it will be reviewed.',
            '',
            '**Security versus recovery.** Some threats are about who can read or change data; others are about getting data back after a mistake. They need different controls, and a backup is not an access control. Keeping them in separate columns, as the Academy\'s sync threat model does, avoids counting one as the other.',
            '',
            '**Honesty about what is not covered.** A good model says what it does not protect against. The sync model in this lesson ends with a list of what is not claimed: no end-to-end encryption, no protection against malicious script running on the site\'s own origin, no guarantee that every piece of data can be recovered, no compliance claim, no independent human review. Those sentences are part of the security work, not a disclaimer after it.',
          ].join('\n'),
        },
        simplifications: [
          'Likelihood and impact use a three-level scale; formal methods such as scoring systems or attack trees are not taught.',
          'The ranking in the worked example is an editorial judgement made for this lesson from the public design documents; the Academy\'s own threat model does not rank its threats.',
        ],
      },
      {
        id: 'sync-ranked',
        type: 'diagram',
        title: 'The cloud sync threats, ranked by residual risk',
        purpose:
          'Notice that the top of the list is not the threat with the largest impact before controls (anonymous access to everyone\'s data), but the ones whose controls are partial or which are accepted, and that each row ends in a check or an owner.',
        exhibit: {
          id: 'sync-threat-ranking',
          kind: 'table',
          title: 'Optional cloud sync: threats ranked by the risk left after the documented controls',
          columns: ['Rank', 'Threat (boundary)', 'Likelihood with controls', 'Impact', 'Disposition', 'Check'],
          rows: [
            ['1', 'Script running on the site\'s origin (an XSS bug or a compromised dependency) reads the token from localStorage and acts as the learner (app page)', 'Low to medium: strict CSP, no third-party scripts, text rendering, few dependencies, but a static site has no HttpOnly cookie', 'High for each affected learner: read, change or delete their synced progress', 'Mitigate partly; accept the rest, documented as not covered', 'CSP and XSS tests; lockfile and npm ci. The compromised-dependency case is not tested beyond the CSP'],
            ['2', 'Excessive requests against the API (app to Supabase)', 'Medium: the publishable key is public and PostgREST has no documented per-user rate limit', 'Medium: quota exhaustion or a paused project stops sync for everyone; local study continues', 'Accept: an attacker is bounded only by server-side limits (5 MiB per request, Auth per-IP limits) and the free plan\'s quotas', 'Documented limitation; revisit if abuse is seen'],
            ['3', 'The provider (Supabase) and the project owner can read synced data and the GitHub identity data held by Supabase Auth (Supabase project)', 'Possible by design: no end-to-end encryption', 'Medium: study data, any free text a learner typed, and identity data such as the e-mail address', 'Accept and disclose; ask learners not to put secrets or personal information in notes', 'Privacy notice and in-app text before sign-in'],
            ['4', 'Data lost through a bad sync or an accidental deletion (recovery, not access)', 'Low: three-way merge, conflict review, pending pushes kept locally', 'Medium: bounded backups live in the same database', 'Mitigate with bounded backups and export; accept that recovery is not guaranteed', 'Scenario tests for backups and restores'],
            ['5', 'Learner code in the Code Lab reaches the network, tokens or sync data (worker to app)', 'Low: separate runner document with connect-src \'self\', APIs removed, no token sent to the runner', 'High if it worked', 'Mitigate', 'Browser probes in Chromium and Firefox'],
            ['6', 'Anonymous caller or user A reads or changes user B\'s rows (user to user, app to API)', 'Low: RLS on every table, functions use auth.uid() and take no user id, anon has no privileges', 'High: every learner\'s data', 'Mitigate', 'pgTAP privilege and policy tests, integration tests'],
            ['7', 'A shared computer: the next person opens a signed-in profile (local profile to local profile)', 'Medium where computers are shared', 'Medium: one learner\'s local progress', 'Accept and disclose; sign-out can remove the local copy', 'UI text'],
            ['8', 'Malformed or malicious import or cloud payload (files and payloads to schemas)', 'Low: size limits, schema validation after migration, newer versions refused, text rendered as text', 'Medium: corrupted local state', 'Mitigate', 'Import and envelope tests'],
          ],
          caption: 'Threats, controls and checks are taken from docs/SYNC_THREAT_MODEL.md, docs/SYNC_ARCHITECTURE.md and docs/PRIVACY.md; the ranking and likelihood wording are this lesson\'s judgement.',
        },
        alt: 'A table of eight threats ranked by residual risk. First, script on the site\'s origin reading the token from local storage: low to medium likelihood thanks to a strict CSP and few dependencies, high impact for each affected learner, partly mitigated and partly accepted as not covered. Second, excessive requests, medium likelihood because the key is public and there is no per-user rate limit, medium impact, accepted with documented limits. Third, the provider and the project owner being able to read synced data and identity data because there is no end-to-end encryption, accepted and disclosed. Fourth, data loss through a bad sync or deletion, mitigated by bounded backups and export, with recovery not guaranteed. Fifth, Code Lab code reaching the network or tokens, low likelihood, mitigated and checked by browser probes. Sixth, one user reading another\'s rows, low likelihood because of row-level security, high impact, mitigated and checked by pgTAP tests. Seventh, a shared computer, accepted and disclosed. Eighth, malformed payloads, mitigated by size limits and schema validation.',
      },
      {
        id: 'worked-sync',
        type: 'worked-example',
        title: 'Worked example: threat-modelling the optional cloud sync',
        problem:
          'The Academy can optionally sync a learner\'s progress to a Supabase project that whoever runs the site sets up. Using only the public design documents, build a threat model of the sync, rank its threats and give each a disposition and a check.',
        assumptions: [
          'Sources: docs/SYNC_ARCHITECTURE.md, docs/SYNC_THREAT_MODEL.md, docs/PRIVACY.md and docs/CLOUD_SYNC_SETUP.md. No configuration values, keys or private data are used or needed.',
          'The design documents record controls and how they were verified; they were written with a model and have had no independent human security review, which the threat model itself states.',
          'Likelihood and impact are this lesson\'s judgement, on a three-level scale, after the documented controls.',
        ],
        steps: [
          {
            text: 'Model the system: a static site on GitHub Pages; the app page in the learner\'s browser with one IndexedDB database per local profile and a sync engine that loads only when needed; a hidden runner document that hosts the Code Lab workers; one Supabase project with Auth (GitHub sign-in with PKCE) and PostgreSQL behind PostgREST functions such as `push_snapshot` and `pull_snapshot`.',
            why: 'Threats are found at flows between components. Without the model, "what can go wrong" turns into a list of generic attacks that may not apply.',
          },
          {
            text: 'Name the assets: learner records (attempts, notes, stories, workspaces, settings, including free text the learner typed), credentials (access and refresh tokens, the PKCE verifier), cloud backups, the Code Lab\'s isolation, and the availability of local study.',
            why: 'Impact is judged per asset. Listing availability of local study as an asset makes "the cloud is down" a threat with a requirement: study must never wait for the cloud.',
          },
          {
            text: 'Draw the trust boundaries: learner code versus the app; the app versus the Supabase API, which anyone can call directly because the publishable key is public; one user versus another; one local profile versus another in the same browser; imported files and cloud payloads versus the app\'s schemas.',
            why: 'The second boundary is the decisive insight: a public key means the browser app is not a gatekeeper. Every rule must hold for a hand-written request, so ownership is enforced in the database, not in the client.',
          },
          {
            text: 'Walk each boundary with STRIDE and list threats: spoofing another user or a forged `user_id`; tampering through a malicious payload or a stale device overwriting newer data; information disclosure through stolen tokens, other users\' rows or the access the provider and the project owner have; denial of service through oversized snapshots or request floods; elevation of privilege through a privileged database function or learner code escaping the Code Lab; and repudiation, which matters little here because each learner acts only on their own data.',
            why: 'STRIDE is a prompt that keeps the search broad. Saying why a category matters little is as useful as listing a threat, because it shows the category was considered.',
          },
          {
            text: 'Rate each threat by likelihood and impact after the documented controls, with a reason. For example: one user reading another\'s rows has high impact but low likelihood, because row-level security covers every table, functions take the user from `auth.uid()` and never from an argument, and pgTAP tests check both; script on the origin reading the token keeps a low-to-medium likelihood, because a static site cannot use an HttpOnly cookie and the design states this is not covered.',
            why: 'Ranking by residual risk puts work where controls are weakest. The threat with the largest impact before controls ranks low once strong, verified controls exist.',
            state: 'Result: the ranked table in the previous segment, from script on the origin (1) to malformed payloads (8).',
          },
          {
            text: 'Give each threat a disposition and a check. Mitigated threats name a control and how it is verified (pgTAP, browser probes, scenario tests). Accepted threats are written down: no end-to-end encryption (disclosed in the privacy notice), no per-user API rate limit (documented), shared computers (stated in the interface).',
            why: 'A mitigation without a check is a hope; an acceptance without a written reason is an oversight. The design\'s "What is not claimed" list is the accepted-risk register.',
          },
          {
            text: 'Excessive requests rank second: the publishable key is public and PostgREST has no documented per-user rate limit. What disposition would you give it, what bounds the damage today, and what would make you revisit it?',
            why: 'Choosing between mitigation and acceptance is the judgement this lesson teaches; the answer must name the bounds and a trigger, not just a label.',
            learnerCompletes: true,
            state:
              'Answer: accept, with the reason and bounds written down. Only server-side limits bound an attacker who calls the API directly: the 5 MiB snapshot limit enforced in the database (which bounds the size of each request, not the number of requests), Supabase Auth\'s per-IP limits and the free plan\'s quotas. Client debounce and bounded backoff only keep honest clients from causing load by accident; by the lesson\'s own rule, a hand-written request ignores them. The cost of abuse is availability of sync, while local study keeps working. Revisit if abuse is observed or the project leaves the free plan, for example with a per-user limit enforced in front of the API.',
          },
        ],
        result:
          'A model with five trust boundaries, eight ranked threats and a disposition and check for each. The top of the ranking is the partial and accepted risks (script on the origin, request floods, access by the provider and the project owner), not the high-impact threats whose controls are strong and tested. The accepted risks are disclosed to learners in the privacy notice and the interface rather than hidden.',
        incorrectApproach: {
          approach: 'List the OWASP Top 10 against the sync, mark every item "mitigated: we use row-level security and HTTPS", and rank nothing.',
          whyItFails:
            'It skips the model, so the decisive boundary (the public key means anyone can call the API directly) never appears, and threats such as access by the provider and the project owner, or a shared computer, are missed. RLS and HTTPS answer two threats, not all of them. With no ranking and no accepted risks, nobody can tell what to work on next or what learners should be told.',
        },
        next: { kind: 'question', id: 'security-attacks-011' },
      },
      {
        id: 'recall-method',
        type: 'recall',
        title: 'Recall: where threat modelling starts',
        item: { kind: 'question', id: 'security-attacks-010' },
      },
      {
        id: 'apply-webhook',
        type: 'application',
        title: 'Application: a ranked threat model of a webhook receiver',
        item: { kind: 'question', id: 'security-attacks-011' },
      },
      {
        id: 'transfer-upload',
        type: 'transfer',
        title: 'Transfer: an upload and processing pipeline',
        item: { kind: 'question', id: 'security-attacks-009' },
        shift:
          'The system is no longer a browser-to-database sync but a file pipeline whose main risks are hostile content in parsers and in the browsers of other users.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Model before listing threats: components, flows, assets and trust boundaries.',
          'A public client key means the client is not a gatekeeper: every rule must hold for a hand-written request.',
          'Rank by likelihood and impact with written reasons, and say whether you rank before or after controls.',
          'Every threat gets a disposition: eliminate, mitigate with a check, transfer, accept with an owner and a reason, or detect.',
          'Keep security controls and recovery controls apart; a backup is not access control.',
          'Write down what is not covered, and tell users what affects them.',
        ],
      },
    ],
    completion: { attempt: ['recall-method', 'apply-webhook', 'transfer-upload'] },
    resources: [{ kind: 'lesson', id: 'security-core-principles' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'c8285ee9db7afe52',
    },
  },
])
