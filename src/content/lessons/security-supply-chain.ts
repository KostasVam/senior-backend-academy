import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'security-supply-chain',
    title: 'Supply chain: lockfiles, pinning, SBOMs, provenance and advisory triage',
    objectives: [
      { concept: 'software-supply-chain', objective: 'sc-pinning' },
      { concept: 'software-supply-chain', objective: 'sc-triage' },
      { concept: 'software-supply-chain', objective: 'sc-inventory-provenance' },
    ],
    level: 3,
    prerequisites: ['security-principles'],
    minutes: 45,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['security-principles'],
      },
      {
        id: 'what-you-ship',
        type: 'explanation',
        title: 'Knowing what you ship, and where it came from',
        depths: {
          refresher: [
            '- **Lockfiles** record the exact resolved version, source and integrity hash of every dependency, transitive ones included. CI must install from the lockfile without changing it (`npm ci`; pip in hash-checking mode).',
            '- **Pinning**: base images by digest, third-party CI actions by full commit SHA. Tags move; digests and commits do not.',
            '- **SBOM**: a machine-readable inventory of each release (CycloneDX or SPDX, ISO/IEC 5962). It turns "are we affected?" into a query.',
            '- **Provenance** (SLSA Build track, npm provenance) records which source and build produced an artefact; from Build L2 it is signed by the build platform. It does not show the code is safe.',
            '- **Triage** an advisory by presence, reachability and exposure in your deployment, not by its severity label; record the decision.',
            '- **Update policy**: regular automated updates, a fast path for advisories that are present, reachable and exposed, tests and a rollback for every upgrade.',
          ].join('\n'),
          foundational: [
            'Most of the code a service runs was written by someone else, and most of it arrives as transitive dependencies nobody chose directly. Supply chain security asks three questions: exactly what is in this release, where did each piece come from, and what do we do when one of them has a vulnerability.',
            '',
            '**Lockfiles.** A manifest such as `package.json` states ranges (`^3.2.0`); the lockfile records the tree that was actually resolved. The npm documentation says `package-lock.json` describes the exact tree so that other machines and CI install the same one, and records for each package its version, where it was fetched from (`resolved`) and an `integrity` hash of the artefact. That only helps if CI refuses to change it. With a lockfile present, `npm install` follows it, but rewrites the lockfile when it no longer matches `package.json`; `npm ci` fails in that case instead and never writes the lockfile. Python\'s equivalent is a fully pinned requirements file with hashes: in pip\'s hash-checking mode every requirement, dependencies included, must be pinned and hashed, or the install fails.',
            '',
            '**Pinning outside the package manager.** `FROM node:22` and `uses: some-org/deploy@v2` are references that can point at different content tomorrow. Pin images by digest and third-party CI actions by full commit SHA, and update them through reviewed pull requests.',
            '',
            '**SBOM.** A software bill of materials lists the components of a release with versions and their dependency relationships. CycloneDX (OWASP and Ecma International) and SPDX (ISO/IEC 5962:2021) are the two common formats; CycloneDX also carries VEX statements, which record whether a known vulnerability actually affects the product. Generate one per build and keep it with the release, so that an advisory can be checked against what is deployed, not against the main branch.',
            '',
            '**Provenance.** SLSA\'s Build track describes levels: at L1 provenance exists (useful against mistakes, easy to forge), at L2 a hosted build platform generates and signs it, at L3 the platform is hardened so runs cannot influence each other or reach the signing secret. npm can publish provenance statements that link a package to its source repository and build. The npm documentation is explicit that provenance does not guarantee a package has no malicious code. It answers "where did this come from?", which makes tampering after the build detectable; it does not answer "is this code safe?".',
            '',
            '**Triage.** A severity score describes a vulnerability in general. Three questions about your deployment decide urgency: is the affected version **present** in what is deployed; is the vulnerable code **reachable** from how you use the package; and is it **exposed** to input an attacker controls. Record the answer, including "not affected, because...", so the next person does not redo the work and so the decision is revisited when usage changes.',
            '',
            '**Adopting a dependency** is a decision with a maintenance cost: who maintains it, how many transitive packages it brings, what it will be trusted with. The Academy\'s own sync threat model lists its controls for this risk: a lockfile, `npm ci` in CI, and few dependencies, with the one large client library loaded only when sync is used.',
          ].join('\n'),
        },
        simplifications: [
          'Signing artefacts (for example with Sigstore) and verifying provenance at deploy time are described, not configured.',
          'Licence compliance, another use of SBOMs, is out of scope.',
        ],
      },
      {
        id: 'worked-triage',
        type: 'worked-example',
        title: 'Worked example: an advisory that is present but not reachable',
        problem:
          '`invoice-intake`, a Python 3.12 service, parses XML invoices that partner companies upload. An advisory arrives for `quill-xml` (fictional), versions below 2.3.0: when a document is parsed with `resolve_entities=True`, external entities are fetched and expanded (XXE), which can read local files or reach internal hosts. Decide what to do.',
        assumptions: [
          'All package names and the advisory are fictional.',
          'The service builds from a requirements file pinned with `==` and hashes, installed in pip\'s hash-checking mode, and an SBOM in CycloneDX format is stored with each release.',
          'The advisory states that the default for `resolve_entities` is `False`.',
        ],
        steps: [
          {
            text: 'Presence: query the SBOMs of the deployed releases for `quill-xml`.',
            why: 'The question is what runs in production, not what the main branch declares. The SBOM answers it per release in minutes.',
            state: 'Release 41 (deployed) contains quill-xml 2.1.4 through `invoice-kit` 3.2.0; release 40 (the rollback target) contains 2.0.9. Both are in the affected range.',
          },
          {
            text: 'Reachability: find every call into the parser, in the service and in `invoice-kit`, and check the options passed.',
            why: 'The vulnerability needs `resolve_entities=True`. If no code path sets it, the vulnerable behaviour is not reachable through this deployment.',
            state: 'The service calls `invoice_kit.read(data)`; `invoice-kit` 3.2.0 calls `quill_xml.parse(data)` with defaults. No configuration or code path sets `resolve_entities`.',
          },
          {
            text: 'Exposure: who controls the input?',
            why: 'Partner uploads come from outside the organisation, so if the path were reachable it would be exposed. Exposure decides how much an error in the reachability analysis would cost.',
            state: 'Exposed input, unreachable path: not affected today, with a high cost if that ever changes.',
          },
          {
            text: 'Decide and record: not affected, because the vulnerable option is never set; upgrade within the normal update window anyway; store the reasoning next to the SBOM as a VEX statement.',
            why: 'A recorded "not affected, because" can be reviewed and must be revisited when usage changes. Upgrading anyway removes the dependency on the analysis staying true.',
          },
          {
            text: 'Upgrade safely: pin `quill-xml==2.3.1` with its hash, regenerate the pinned file, run the test suite plus a test that parses a document with an external entity and expects it not to be resolved, deploy as a canary, and keep release 41\'s image digest as the rollback target.',
            why: 'An upgrade is a change like any other: tests that cover the risk, a gradual rollout and a known way back. The extra test also guards against a future default change.',
          },
          {
            text: 'A month later, `invoice-kit` 4.0 is proposed; its changelog says it now parses with `resolve_entities=True` to support a new invoice format. What changes in your triage?',
            why: 'Reachability is a property of how code is used, not of the package; it can change with any upgrade.',
            learnerCompletes: true,
            state:
              'Answer: the path becomes reachable and exposed, so if any affected `quill-xml` version could be resolved, the advisory would be urgent. The recorded VEX reasoning no longer holds and must be re-evaluated in the pull request that upgrades `invoice-kit`; the SBOM diff in that pull request shows the change. The safe options are to keep `quill-xml` at 2.3.1 or later and to require entity resolution to stay off for untrusted documents, which the test from the previous step now enforces.',
          },
        ],
        result:
          'The advisory is present in both deployed releases but not reachable, so it is fixed in the normal window rather than as an emergency, with the decision recorded and a test that would fail if the vulnerable option were ever turned on. The same three questions applied to the question that follows lead to the opposite urgency.',
        incorrectApproach: {
          approach: 'Sort advisories by severity score, upgrade the highest-rated ones first by editing the version in the requirements file, and ship without a recorded decision.',
          whyItFails:
            'Severity says nothing about presence, reachability or exposure in this deployment, so effort goes to whatever is rated highest rather than what is exploitable. Editing a version by hand without regenerating the pinned and hashed file can fail the install or leave transitive versions inconsistent, and without a record the next advisory for the same package is analysed again from scratch.',
        },
        next: { kind: 'question', id: 'security-attacks-016' },
      },
      {
        id: 'recall-pinning',
        type: 'recall',
        title: 'Recall: pinning and credentials in CI',
        item: { kind: 'question', id: 'infra-delivery-007' },
      },
      {
        id: 'apply-advisories',
        type: 'application',
        title: 'Application: two advisories the day before a release',
        item: { kind: 'question', id: 'security-attacks-016' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Commit lockfiles and install from them unchanged in CI (`npm ci`, pip hash-checking mode).',
          'Pin base images by digest and third-party actions by commit SHA.',
          'Generate an SBOM per release (CycloneDX or SPDX) and keep it with the release.',
          'Provenance shows where an artefact came from; it does not show the code is safe.',
          'Triage by presence, reachability and exposure, record the decision, and revisit it when usage changes.',
          'Every upgrade gets tests for the risk, a gradual rollout and a rollback target.',
        ],
      },
    ],
    completion: { attempt: ['recall-pinning', 'apply-advisories'] },
    resources: [{ kind: 'lesson', id: 'security-threat-model-cloud-sync' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: '7eda45f753d92a12',
    },
  },
])
