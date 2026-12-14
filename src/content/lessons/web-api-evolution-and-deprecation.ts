import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'web-api-evolution-and-deprecation',
    title: 'Evolving an API: compatible changes, versions and deprecation',
    objectives: [
      {
        concept: 'api-contracts-and-errors',
        objective: 'ac-compat',
      },
      {
        concept: 'api-contracts-and-errors',
        objective: 'ac-deprecation',
      },
    ],
    level: 3,
    prerequisites: ['rest-resource-design', 'json-and-serialization'],
    minutes: 35,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['rest-resource-design', 'json-and-serialization'],
      },
      {
        id: 'evolution-explained',
        type: 'explanation',
        title: 'Change without breaking, then retire deliberately',
        depths: {
          refresher:
            '- The test for a change: does a client built against the old contract **still work** against the new server?\n- **Compatible:** new optional response fields (for tolerant readers), new optional request fields with defaults, new endpoints, new values only where clients were told to expect them.\n- **Breaking:** removing or renaming a field, changing its type or format, making a request field required, changing semantics.\n- Most needed changes can be made **additively**: add the new form next to the old one. Only **removing** the old form breaks.\n- Versions: prefer evolving one field, endpoint or representation over a second copy of the whole API.\n- **Deprecation:** mark a retired endpoint with `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers, a retired field in the schema, and above all give direct notice; measure remaining use per consumer; remove in steps after the date.',
          foundational:
            "An API has consumers you do not deploy. Once a field or an endpoint is published, someone depends on it, often in a way you did not intend. Evolving an API is therefore two separate activities: making changes that existing clients survive, and retiring old forms deliberately when they must go.\n\n**Compatible changes.** A change is compatible if a client built against the old contract keeps working. In JSON the field name is the contract, so adding an optional response field is compatible for clients that ignore unknown fields, and APIs should document that clients must. Adding an optional request field with a server-side default is compatible. Renaming, removing or retyping a field, making a request field required, or changing what a field means are breaking. Enumerations are a trap: adding a value breaks clients that treat the list as closed, such as a switch without a default branch or a generated enum type that rejects unknown values. Documenting from the start that new values may appear makes such a client's failure its own bug rather than your breaking change, but the client still fails, so add values with care.\n\n**Additive evolution.** Most changes that seem to need a break can be done in two steps. To change a field's type, add a new field with the new type, populate both, and deprecate the old one. To replace an endpoint, ship the replacement first. The only breaking step left is the removal, and it can be planned.\n\n**Versions.** A new major version of the whole API (`/v2/...`) doubles what must be run, tested, secured and documented until every consumer has moved, which for external consumers can take years. It is justified when the resource model itself changes so much that additive evolution would leave a contradictory contract. Smaller units are usually enough: a new field, a new endpoint, or a versioned representation of one resource selected by a media type or a header.\n\n**Deprecation.** Deprecating announces that something will be removed. RFC 9745 defines the `Deprecation` response header, whose value is the date from which the resource is deprecated, and a `deprecation` link to documentation. RFC 8594 defines `Sunset`, the date after which it is expected to stop responding. Both headers describe the **resource** that returns them, so they suit a retired endpoint or version; to retire one field, mark it deprecated in the API schema (OpenAPI has a `deprecated` flag) and the changelog instead, or the headers would tell clients the whole endpoint is going away. Tooling and careful clients use these signals; most people learn from direct notice through registered contacts, changelogs and the developer portal.\n\n**Measure before removing.** With an API key per consumer, the provider can count calls to a deprecated endpoint or uses of a deprecated request parameter per consumer and contact the remaining ones by name. Which response fields a client reads is invisible to the provider; confirmation from each consumer, or SDK version telemetry, stands in for it. Without measurement, the removal date becomes the day you learn who depended on it.\n\n**Remove in steps.** Short planned **brownouts** (for example an hour of `410 Gone` with a message naming the replacement) a few weeks before the date find consumers who missed every notice while they can still react. After removal, a clear error pointing to the replacement is kinder than a bare 404.",
        },
        simplifications: [
          'Protobuf evolution was covered in the lesson *Designing a web API: resources, pages, JSON, contracts, errors and validation*, and the recall check revisits it. GraphQL and SDK versioning are left out; the same principles apply with different details.',
        ],
      },
      {
        id: 'change-table',
        type: 'diagram',
        title: 'Classifying changes to a JSON API',
        purpose:
          'Notice that almost every breaking change has an additive alternative, and that the breaking step is always the removal.',
        exhibit: {
          id: 'change-classes',
          kind: 'table',
          title: 'Common changes, whether they break existing clients, and the additive alternative',
          columns: ['Change', 'Breaks existing clients?', 'Additive alternative'],
          rows: [
            ['Add an optional response field', 'No, for tolerant readers', '(already additive)'],
            ['Add a required request field', 'Yes', 'Make it optional with a server-side default'],
            ['Rename or remove a response field', 'Yes', 'Add the new field, keep the old one, deprecate it'],
            ["Change a field's type or format", 'Yes', 'Add a field with the new type, populate both'],
            [
              'Add a value to an enumeration',
              'For clients with a closed list',
              'Document that new values may appear; add a default branch',
            ],
            [
              'Replace an endpoint',
              'Only when the old one is removed',
              'Ship the replacement first, deprecate the old one',
            ],
          ],
          caption: 'Tolerant readers ignore unknown fields; document that clients must.',
        },
        alt: 'A table of six changes. Adding an optional response field does not break tolerant readers. Adding a required request field breaks; make it optional with a default instead. Renaming or removing a response field breaks; add the new one and deprecate the old. Changing a type or format breaks; add a field with the new type. Adding an enumeration value breaks clients with a closed list; document that new values may appear. Replacing an endpoint breaks only when the old one is removed; ship the replacement first.',
      },
      {
        id: 'worked-deprecation',
        type: 'worked-example',
        title: 'Worked example: replacing an order status field',
        problem:
          'Larkfield Books, a fictional online bookshop, exposes `GET /orders/{id}` to about 150 partner shops, each with its own API key. The response has `status` with values `open`, `shipped` and `closed`. The business now needs to distinguish `partly-shipped` and `returned`, and wants a cleaner model: `fulfilment` with the state of each parcel. Plan the change.',
        assumptions: [
          'Partners ignore unknown response fields, as the documentation requires.',
          'Some partners switch over the three status values without a default branch.',
          'Partners are told about changes by e-mail to a registered technical contact.',
        ],
        steps: [
          {
            text: 'Do not add `partly-shipped` and `returned` to `status`. Partners that switch over the three known values would fail or misbehave on an unknown value.',
            why: 'Adding an enumeration value is breaking for clients with a closed list, and the documentation never promised new values.',
          },
          {
            text: 'Add a new `fulfilment` object with per-parcel states, including the new ones, and keep filling `status` exactly as before: a partly shipped order keeps the value it would have had until now.',
            why: 'Old clients keep receiving the values they understand, with unchanged meaning; new clients get the full model. Nobody breaks.',
            learnerCompletes: true,
          },
          {
            text: 'Deprecate `status`: mark it deprecated in the OpenAPI schema, describe it in the changelog and a migration note, and e-mail every technical contact with the timeline: removal in nine months. Do not send `Deprecation` or `Sunset` headers on `GET /orders/{id}`: both RFCs scope them to the whole resource, so clients would read them as the endpoint going away.',
            why: 'Headers describe resources, not fields. A schema flag reaches tooling, direct notice reaches people, and nine months fits partners that release a few times a year.',
          },
          {
            text: 'Measure what you can. A provider cannot see which response fields a client reads, so ask each technical contact to confirm when they no longer read `status`, and keep a list by API key of who has not. If partners use your SDK, the SDK version in the `User-Agent` shows who is on a release that still reads it. Contact those who have not confirmed at three months and one month before the date.',
            why: 'Per-key counts work for endpoints and request parameters; for a response field, confirmation and SDK versions are the only honest signals.',
          },
          {
            text: 'Two weeks before the date, omit `status` for one hour on two weekday mornings, announced in advance; then remove it on the date.',
            why: 'A brownout finds consumers who missed every notice while they can still react.',
          },
        ],
        result:
          'The new model ships on day one without breaking anyone. The old field disappears after nine months, with each remaining partner known by name and contacted, and brownouts flushing out the rest. No `/v2` of the API was needed.',
        incorrectApproach: {
          approach:
            'Publish `/v2/orders/{id}` with the new model and announce that `/v1` will be switched off in a year.',
          whyItFails:
            'The whole API now exists twice, to be run, secured and documented for a year or more, for a change to one field. Partners must migrate every call, not just the one they care about, so many will wait until the deadline, and the deadline will slip.',
        },
      },
      {
        id: 'recall-compat',
        type: 'recall',
        title: 'Check: changes that existing clients survive',
        item: {
          kind: 'question',
          id: 'networking-api-002',
        },
      },
      {
        id: 'apply-retire',
        type: 'application',
        title: 'Application: retiring part of a public API',
        item: {
          kind: 'question',
          id: 'networking-api-009',
        },
      },
      {
        id: 'transfer-events',
        type: 'transfer',
        title: 'Transfer: changing an event many consumers read',
        item: {
          kind: 'question',
          id: 'networking-api-010',
        },
        shift:
          'The producer of an event cannot see who reads which field, and old events stay in the topic and come back in replays and retries, so the old shape lives on after the change.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A change is compatible if a client built against the old contract keeps working.',
          'Add the new form next to the old one; only the removal breaks.',
          'Prefer evolving a field, endpoint or representation over a second copy of the whole API.',
          'Mark retired endpoints with Deprecation and Sunset headers and retired fields in the schema, and above all tell people directly.',
          'Measure remaining use per consumer before removing; remove in steps, with brownouts before the date.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-compat', 'apply-retire', 'transfer-events'],
    },
    resources: [
      {
        kind: 'lesson',
        id: 'web-api-design-essentials',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation'],
      fingerprint: '88c42e15b9799206',
      limitations:
        "Part 7A. Second-model review with RFC 9745 and RFC 8594 read: header formats, resource scope (headers mark a retired endpoint, a schema flag marks a field), the deprecation link and date order. Two rounds; findings applied, the last fixes verbatim. Usage measurement and timelines are practice, not sourced. No human review.",
    },
  },
])
