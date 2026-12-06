import { defineQuestions } from '@/content/define'

export default defineQuestions('networking-api', 'http-semantics', [
  {
    id: 'networking-http-001',
    tags: ['status-codes', 'authentication', 'authorization', 'conflict', 'conditional-requests', 'rest'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Choosing the status code for six API outcomes',
    prompt:
      'An API follows the HTTP semantics of RFC 9110. Match each outcome with the status code that describes it **most precisely**. Each code is used at most once, and two codes are not used.',
    left: [
      { id: 'no-credentials', text: '`GET /accounts/42` arrives without an `Authorization` header, or with an access token that has expired.' },
      { id: 'no-permission', text: 'A valid token identifies a user with the *viewer* role, who calls `DELETE /accounts/42`. Only administrators may delete accounts.' },
      { id: 'state-conflict', text: '`POST /orders/981/cancel` is well-formed and permitted, but order 981 has already shipped and can no longer be cancelled.' },
      { id: 'semantic-invalid', text: '`POST /transfers` carries syntactically valid JSON of the right media type, but `amount` is `-50` and the API requires a positive amount.' },
      { id: 'queued', text: '`POST /reports` passes validation and is put on a queue. A worker will produce the report in a few minutes.' },
      { id: 'stale-etag', text: '`PUT /documents/7` carries `If-Match: "v3"`, but the current entity tag of the document is `"v5"`.' },
    ],
    right: [
      { id: 's401', text: '`401 Unauthorized`' },
      { id: 's403', text: '`403 Forbidden`' },
      { id: 's409', text: '`409 Conflict`' },
      { id: 's422', text: '`422 Unprocessable Content`' },
      { id: 's202', text: '`202 Accepted`' },
      { id: 's412', text: '`412 Precondition Failed`' },
      { id: 's201', text: '`201 Created`' },
      { id: 's304', text: '`304 Not Modified`' },
    ],
    pairs: {
      'no-credentials': 's401',
      'no-permission': 's403',
      'state-conflict': 's409',
      'semantic-invalid': 's422',
      queued: 's202',
      'stale-etag': 's412',
    },
    explanation:
      '- **401 Unauthorized** means the request lacks valid **authentication** credentials. The name is historical; it is about who you are. The response carries a `WWW-Authenticate` header, and the client can fix it by obtaining or refreshing a token.\n- **403 Forbidden** means the server knows who you are and refuses: an **authorization** failure. Repeating the request with the same credentials will not help.\n- **409 Conflict** means the request conflicts with the **current state** of the resource. Cancelling a shipped order is a valid request that the resource\'s state does not allow.\n- **422 Unprocessable Content** means the server understood the media type and the syntax but cannot process the instructions: a semantic validation failure.\n- **202 Accepted** means the request was accepted for processing that has not completed. It makes no promise about the outcome, so the response should say where to check status.\n- **412 Precondition Failed** means a condition supplied by the client in a header such as `If-Match` evaluated to false. This is the optimistic concurrency signal: "the version you edited is no longer current".\n\nNot used: `201 Created` would say the report exists already, which is not true for queued work. `304 Not Modified` answers a conditional `GET` with `If-None-Match`, telling a cache that its copy is still valid; it is not an error for writes.\n\nThe pairs that are confused most often are 401 with 403 (identity versus permission) and 409 with 412 (a state conflict detected by the server\'s own rules versus a failed precondition that the client sent).',
    productionImplications:
      'Clients, gateways and SDKs branch on status codes, so a wrong code causes wrong automated behaviour. A 401 typically triggers a token refresh and one retry; returning 401 for a permission problem produces refresh loops, and returning 403 for an expired token logs users out for no reason. A 5xx or 429 invites a retry, a 4xx does not, so reporting a validation failure as 500 creates retry storms and false alerts. Dashboards and SLOs usually count 5xx as server failures and 4xx as client errors, which means status code discipline determines whether your error budget means anything. Whatever the code, return a machine-readable body, for example RFC 9457 problem details, so clients do not parse messages.',
    misconceptions: [
      {
        claim: '401 Unauthorized is the code for "you are not allowed to do this".',
        correction: 'Despite its name, 401 is about authentication. A known caller who lacks permission gets 403.',
      },
      {
        claim: '202 Accepted means the operation succeeded.',
        correction: 'It means the request was received and will be processed later. The work can still fail, so the client needs a status resource or a callback.',
      },
      {
        claim: '409 and 412 are interchangeable for concurrent updates.',
        correction: '412 is specifically the result of a precondition header sent by the client. Use 409 when the server detects the conflict from the resource state itself.',
      },
    ],
    modelAnswer:
      'Missing or expired credentials is 401, because that is an authentication problem and the client can fix it by authenticating. A known user without the right role is 403, authorization. Cancelling an order that has shipped is 409, a conflict with the current state of the resource. Valid JSON with a negative amount is 422, well-formed but semantically invalid. Queued work is 202 with a link to a status resource, because nothing has been produced yet. And an if-match that no longer matches is 412, precondition failed, which is how optimistic concurrency shows up in HTTP. I keep these precise because clients automate on them: 401 triggers a token refresh, and a 5xx triggers retries.',
    followUps: [
      {
        prompt: 'When would you deliberately return 404 instead of 403?',
        difficulty: 'intermediate',
        keyPoints: [
          'When revealing that the resource exists is itself an information leak, for example another tenant\'s object id',
          'RFC 9110 explicitly allows 404 to hide the existence of a forbidden resource',
          'Apply it consistently, otherwise response differences or timing still reveal existence',
          'Log the real reason server-side for support and security monitoring',
        ],
      },
      {
        prompt: 'Design the response sequence for a long-running export started with POST, from the first response to the download.',
        difficulty: 'advanced',
        keyPoints: [
          '202 Accepted with a Location (or body link) pointing at a status resource, and an identifier',
          'GET on the status resource returns 200 with state such as pending, running, failed or done; Retry-After guides polling',
          'When done, the status resource links to the result, or answers 303 See Other to it',
          'Failure of the job is reported in the status resource body, not as a 5xx of the status endpoint',
          'Make the initial POST idempotent with a client-supplied key so a retry does not start a second export',
        ],
      },
    ],
    prerequisites: ['HTTP request and response model', 'Authentication versus authorization'],
    versions: [{ tech: 'HTTP', range: 'RFC 9110 (2022)', note: '422 is named "Unprocessable Content" in RFC 9110; older texts call it "Unprocessable Entity".' }],
    references: [
      { title: 'RFC 9110: HTTP Semantics, Status Codes', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec', locator: 'Section 15' },
      { title: 'RFC 9457: Problem Details for HTTP APIs', url: 'https://www.rfc-editor.org/rfc/rfc9457', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'networking-http-002',
    tags: ['http-methods', 'idempotency', 'safe-methods', 'put', 'patch', 'delete', 'retries'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Safe and idempotent methods and what they permit',
    prompt:
      'Which of the following statements about HTTP method properties, as defined in RFC 9110 and RFC 5789, are **correct**? Select all that apply.',
    options: [
      {
        id: 'put',
        text: '`PUT` is idempotent but not safe: sending the same `PUT` several times is intended to leave the resource in the same state as sending it once.',
        rationale:
          'Correct. `PUT` replaces the state of the target resource with the enclosed representation, so repeats converge on the same state. It is not safe, because it asks for a state change.',
      },
      {
        id: 'delete-404',
        text: '`DELETE` is idempotent even when the first call returns `204` and an identical second call returns `404`.',
        rationale:
          'Correct. Idempotency is defined by the intended effect on the server, not by identical responses. After one call or two, the resource is gone.',
      },
      {
        id: 'patch',
        text: '`PATCH` is idempotent by definition, because it describes a modification of a single resource.',
        rationale:
          'Wrong. RFC 5789 defines `PATCH` as neither safe nor idempotent. A patch such as "append this item" or "increment by 1" has a different effect each time. A specific patch can be made idempotent, for example with `If-Match`.',
      },
      {
        id: 'safe-side-effects',
        text: 'Because `GET` is safe, a server must not cause any side effect when handling it, including writing access logs or updating counters.',
        rationale:
          'Wrong. Safe means the client does not request and is not accountable for a state change. The specification explicitly notes that servers may log requests or have other side effects of their own.',
      },
      {
        id: 'retry',
        text: 'A client or proxy may automatically retry an idempotent request after a connection failure, but should not do so for a `POST` unless it knows that request to be idempotent or knows that the original was never applied.',
        rationale:
          'Correct. This is the practical consequence of the property: after a failure the sender cannot tell whether the request was processed, and only for idempotent requests is repeating it harmless.',
      },
      {
        id: 'idempotent-safe',
        text: 'Every idempotent method is also safe.',
        rationale:
          'Wrong, it is the other way round: every safe method is idempotent. `PUT` and `DELETE` are idempotent and change state.',
      },
    ],
    answer: ['put', 'delete-404', 'retry'],
    explanation:
      'Two separate properties:\n\n- **Safe**: the method\'s defined semantics are read-only. The client does not ask for, and cannot be held responsible for, a state change. `GET`, `HEAD`, `OPTIONS` and `TRACE` are safe. Servers may still log, count or cache.\n- **Idempotent**: the intended effect of several identical requests is the same as that of one. All safe methods are idempotent, and so are `PUT` and `DELETE`.\n\n`POST` and `PATCH` are neither. `PUT` is idempotent because it carries the complete new state; `PATCH` carries a change, and whether repeating a change is harmless depends on the change.\n\nIdempotency is about **effect, not response**. The second `DELETE` may return 404 and the method is still idempotent. Likewise a server may log each request or bump a version history.\n\nWhy it matters: when a connection breaks after a request was sent, the sender does not know whether the server processed it. Clients, proxies and load balancers are allowed to resend idempotent requests automatically. For a non-idempotent request, an automatic resend can duplicate the effect, so it is permitted only when the sender knows that particular request is idempotent, which is what an idempotency key provides, or can tell that the original request was never applied.',
    productionImplications:
      'Infrastructure relies on these definitions. HTTP client libraries, service meshes and load balancers retry `GET`, `PUT` and `DELETE` on connection errors by default or on request, so a `GET` handler that changes state ("GET /unsubscribe?id=...") will be executed by retries, link prefetchers and crawlers. Conversely, modelling an operation as `PUT` to a client-chosen URL makes it retry-safe for free, where a `POST` needs an idempotency key. Check what your gateway and client actually retry and on which methods, and make `PATCH` handlers conditional on `If-Match` when a blind repeat would be harmful.',
    misconceptions: [
      {
        claim: 'Idempotent means the same response every time.',
        correction: 'It means the same intended effect on server state. Status codes and bodies of repeated calls may differ.',
      },
      {
        claim: 'PUT and PATCH differ only in how much of the resource is sent.',
        correction: 'They differ in semantics: PUT replaces the state and is idempotent; PATCH applies a change and has no idempotency guarantee.',
      },
      {
        claim: 'Safe methods have no server-side effects.',
        correction: 'They have no effects that the client requested. Logging, metrics, caching and even billing for API usage are compatible with a safe method.',
      },
    ],
    modelAnswer:
      'Safe and idempotent are two different properties. Safe means read-only semantics from the client\'s point of view: get, head, options. The server can still log or count. Idempotent means that repeating the identical request has the same intended effect as sending it once: that covers the safe methods plus put and delete. Post and patch are neither; a patch that appends or increments is clearly not idempotent. Idempotency is about the effect, not the response, so a second delete returning 404 is fine. The reason I care is retries: after a broken connection the client cannot know whether the request was applied, and clients and proxies may automatically resend idempotent requests, but not a post unless it carries something like an idempotency key.',
    followUps: [
      {
        prompt: 'Give an example of a PATCH that is idempotent and one that is not, and say how to make the second one safe to retry.',
        difficulty: 'intermediate',
        keyPoints: [
          'Idempotent: a merge patch that sets a field to a value, such as status = SUSPENDED',
          'Not idempotent: a JSON Patch that appends to an array, or a body that says increment by 1',
          'Make it conditional with If-Match on the ETag: the retry fails with 412 because the first attempt changed the version',
          'Or express the change as the resulting absolute value, or use an idempotency key',
        ],
      },
      {
        prompt: 'An endpoint "PUT /accounts/42/balance" with body {"delta": -50} is in production. What is wrong and how would you correct the design?',
        difficulty: 'advanced',
        keyPoints: [
          'It uses PUT for a relative change, so it is not idempotent although every intermediary may assume it is',
          'A retried or duplicated request debits twice',
          'Model the debit as a new resource: POST /accounts/42/transactions with an idempotency key, or PUT /accounts/42/transactions/{client-generated-id}',
          'The balance becomes derived state; conditional requests protect direct edits if they exist at all',
        ],
      },
    ],
    prerequisites: ['HTTP methods', 'Retries after network failures'],
    versions: [{ tech: 'HTTP', range: 'RFC 9110 (2022), RFC 5789 (PATCH)' }],
    references: [
      { title: 'RFC 9110: HTTP Semantics, Common Method Properties', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec', locator: 'Section 9.2' },
      { title: 'RFC 5789: PATCH Method for HTTP', url: 'https://www.rfc-editor.org/rfc/rfc5789', kind: 'spec', locator: 'Section 2' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'networking-http-003',
    tags: ['idempotency-key', 'post', 'retries', 'payments', 'api-design', 'exactly-once'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Making a payment-creating POST safe to retry',
    prompt:
      'Your team owns `POST /payments`, which charges a customer through an external payment provider. Mobile clients on poor networks time out and retry, and some customers have been charged twice.\n\nDesign the endpoint so that retries are safe. Describe the contract with the client, what the server stores and when, the responses for each case, and the failure modes you have to handle.',
    rubric: [
      { id: 'why', text: 'Explains the root problem: after a timeout the client cannot tell a lost request from a lost response, so it must retry, and POST has no built-in idempotency', weight: 2, level: 'must' },
      { id: 'client-key', text: 'The client generates a unique key per logical operation (for example a UUID), sends it in an Idempotency-Key header, and reuses the same key on every retry of that operation', weight: 3, level: 'must' },
      { id: 'server-store', text: 'The server records the key with the outcome and returns the stored outcome for a repeated key instead of executing again', weight: 3, level: 'must' },
      { id: 'atomic', text: 'Makes claiming the key atomic with a unique constraint or equivalent, and ties the key record to the business change in one transaction; no check-then-insert', weight: 3, level: 'must' },
      { id: 'in-flight', text: 'Handles a duplicate that arrives while the first request is still running: reject with 409 (or wait), never run both', weight: 2, level: 'senior' },
      { id: 'fingerprint', text: 'Stores a fingerprint of the request and rejects reuse of a key with a different payload (422); scopes keys per client or tenant', weight: 2, level: 'senior' },
      { id: 'what-to-store', text: 'Decides which outcomes are stored and replayed (final results, including business declines) and which are not (transient failures that should be retried)', weight: 2, level: 'senior' },
      { id: 'retention', text: 'Defines key retention and its consequence: after expiry a late retry is treated as a new request', weight: 1, level: 'senior' },
      { id: 'downstream', text: 'Deals with the provider call that cannot be inside the database transaction: pass an idempotency key downstream, persist intent before calling, and recover or reconcile unknown outcomes', weight: 3, level: 'staff' },
      { id: 'end-to-end', text: 'Treats idempotency as an end-to-end property across client, service, provider and any events published, and verifies it with duplicate-injection tests and reconciliation', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Checks whether the key exists and then inserts it, without a unique constraint or lock',
      'Lets the server generate the key, or has the client send a new key on each retry',
      'Keeps keys only in a cache that can evict them, and treats a missing key as a new request',
      'Proposes deduplicating on amount and customer within a time window as the main mechanism',
      'Ignores the case where the provider was charged but the service crashed before recording it',
    ],
    explanation:
      '**The problem.** A timeout tells the client nothing about whether the charge happened. Not retrying loses payments; retrying a plain `POST` can charge twice. The request must carry an identity that survives retries.\n\n**Contract.** The client creates a unique `Idempotency-Key` for each logical payment attempt, typically a UUID generated when the user confirms, persists it with the pending operation, and sends the same key on every retry. The server promises: the same key and the same request produce the same effect once and the same response every time.\n\n**Server mechanics.**\n\n1. In one database transaction, insert a row (client id, key, request fingerprint, status `IN_PROGRESS`) into a table with a **unique constraint** on (client id, key). The insert is the claim. If it succeeds, this request owns the operation.\n2. If the insert hits the unique constraint, the key is known. Same fingerprint and a stored result: return that stored status code and body. Same fingerprint but still in progress: `409 Conflict`, the client retries later. Different fingerprint: `422`, because the key is being reused for a different request. A missing header on this endpoint is a `400`.\n3. The owner performs the operation, then stores the final response in the key row in the same transaction as the payment state change.\n\n**The hard part: the provider call.** It cannot be rolled back with the database transaction. So persist the payment in a `PENDING` state first, commit, then call the provider **with an idempotency key derived from ours**, then record the result. If the service crashes between the call and the recording, the key row is still `IN_PROGRESS`: a retry or a recovery job repeats the provider call with the same downstream key, which returns the original result instead of charging again, or queries the provider for the payment status.\n\n**What to store.** Final outcomes, including a business decline, are replayed. Transient failures (provider unavailable, our own 5xx before any effect) are not final: release or mark the key so the retry can execute.\n\n**Retention.** Keys are kept for a bounded period that comfortably exceeds the clients\' retry horizon, commonly 24 hours or more. After expiry, a retry is a new request, so client retry policies must end before then.\n\nThe status codes above follow the IETF draft for the `Idempotency-Key` header, which is still a draft; the pattern is well established in payment APIs.',
    productionImplications:
      'The idempotency table is on the critical path of every payment, so it needs the same durability as the payment itself: the same database, not a cache with eviction. Watch for stuck `IN_PROGRESS` rows; they indicate crashes mid-operation and need an automated recovery path that asks the provider for the truth. Measure the replay rate (it shows real-world retry behaviour) and alert on fingerprint mismatches, which point at client bugs. Test with fault injection: duplicate requests in parallel, kill the process after the provider call, delay responses beyond the client timeout. Finally, reconcile against the provider daily, because idempotency keys reduce duplicates but only reconciliation proves there are none.',
    misconceptions: [
      {
        claim: 'Checking for an existing payment with the same amount and customer in the last minute is good enough.',
        correction: 'Two legitimate identical purchases look the same as a retry, and two concurrent retries both pass the check. Identity must come from an explicit key and be enforced by a unique constraint.',
      },
      {
        claim: 'An idempotency key gives exactly-once processing.',
        correction: 'It gives at-least-once delivery with deduplicated effects, within the retention window and only where every step, including downstream calls, honours a key.',
      },
      {
        claim: 'The server should generate the idempotency key and return it.',
        correction: 'If the first response is lost, the client never learns the key. It has to be chosen by the client before the first attempt.',
      },
    ],
    modelAnswer:
      'The cause is that a timeout does not tell the client whether the charge happened, so it retries, and a plain post executes twice. I would require an idempotency key header on this endpoint: the client generates a UUID when the user confirms the payment, stores it, and sends the same key on every retry.\n\nOn the server I have a table with a unique constraint on client and key. The first thing a request does is insert its key with a hash of the request body and status in progress. If the insert succeeds, this request owns the operation. If it violates the constraint, I look at the existing row: if it has a stored result and the hash matches, I return the stored response; if it is still in progress, I return 409 so the client backs off; if the hash differs, 422, because that is a different request under the same key.\n\nThe difficult part is the provider. I cannot put that call in my transaction, so I commit the payment as pending first, then call the provider passing an idempotency key derived from mine, then store the result and the response against the key. If I crash in between, the retry or a recovery job repeats the provider call with the same key or queries the payment status, so the customer is not charged again.\n\nI store final outcomes, including declines, and I do not store transient failures, so those can be retried. Keys are retained longer than any client retry window, a day or more, in the same database as the payments, not in a cache. And I would still run daily reconciliation with the provider, because that is what proves there are no duplicates.',
    followUps: [
      {
        prompt: 'Two requests with the same key arrive 5 ms apart on different instances. Walk through what each one does.',
        difficulty: 'advanced',
        keyPoints: [
          'Both try to insert the key row; the unique constraint lets exactly one succeed',
          'The second insert blocks until the first transaction commits or rolls back, then fails with a unique violation (or succeeds if the first rolled back)',
          'The loser reads the row: status in progress, so it returns 409 with Retry-After, or waits and polls with a deadline',
          'It must not execute the operation or call the provider',
          'A check-then-insert without the constraint would let both pass the check',
        ],
        modelAnswer:
          'Both instances try to insert the same client and key. The unique index makes that a race with one winner. The second insert waits on the first transaction; when the first commits its in-progress row, the second gets a unique violation. The loser then reads the row, sees in progress with a matching fingerprint, and answers 409 with a retry-after, or, if we prefer, waits briefly for the result and returns it. What it never does is run the payment. That is why the claim has to be an insert under a unique constraint and committed before the provider call; a select followed by an insert would let both requests through.',
      },
      {
        prompt: 'The process dies after the provider accepted the charge and before your service recorded the result. What does the client see on retry, and how does the system converge?',
        difficulty: 'expert',
        keyPoints: [
          'The key row is IN_PROGRESS and the payment row PENDING, with no stored response',
          'A naive retry gets 409 forever unless in-progress claims expire or are recoverable',
          'Recovery: a lease or timestamp on the claim; after it expires, a retry or a background job takes over',
          'The takeover repeats the provider call with the same downstream idempotency key, or queries the provider by our reference, and records the true outcome',
          'If the provider offers neither idempotency nor lookup, the outcome is unknown and must go to reconciliation rather than be guessed',
        ],
        modelAnswer:
          'After the crash I have a key row in progress and a payment in pending, and the provider has taken the money. When the client retries, the row exists but nobody is working on it, so I cannot just answer 409 forever. I put a lease on the claim: if it is older than the processing timeout, the retry, or a recovery job, takes it over. The takeover does not charge blindly. It calls the provider again with the same downstream idempotency key, which returns the original charge, or it looks the payment up by our reference. Then it records the result and the client gets the proper response. If a provider gave me neither idempotent retries nor a lookup, I would mark the payment as unknown, tell the client it is being processed, and resolve it through reconciliation, because guessing in either direction is how double charges or lost payments happen.',
      },
      {
        prompt: 'Could you avoid the idempotency key by changing the shape of the API?',
        difficulty: 'expert',
        keyPoints: [
          'Let the client choose the resource identifier and use PUT /payments/{id}: PUT is idempotent by definition and the id plays the role of the key',
          'Or split into create-intent (cheap, repeatable) and confirm (conditional on the intent state)',
          'The server-side work is the same: a unique constraint on the client-supplied id, fingerprint comparison, in-progress handling',
          'Benefit: generic HTTP clients and proxies may retry PUT safely; cost: clients must generate ids, and the id space must be scoped per client',
        ],
        modelAnswer:
          'Yes, by letting the client name the resource. If the client generates the payment id and calls put on payments slash id, the method is idempotent by its HTTP semantics and the id is the idempotency key. Intermediaries are then even allowed to retry it. Another shape is a two-step flow: create a payment intent, which is harmless to repeat, and then confirm it, where the confirm is conditional on the intent still being unconfirmed. In both cases the server work does not go away: I still need a unique constraint on the client-supplied identifier, a check that a repeat carries the same content, and handling for the in-flight case. It moves the key from a header into the URL, which I find cleaner for new APIs, while the header is easier to retrofit onto an existing post.',
      },
    ],
    prerequisites: ['HTTP method idempotency', 'Database unique constraints and transactions', 'At-least-once delivery'],
    versions: [
      { tech: 'IETF draft-ietf-httpapi-idempotency-key-header', range: 'Internet-Draft, not yet an RFC', note: 'Status codes 400, 409 and 422 for the header are taken from the draft.' },
    ],
    references: [
      { title: 'IETF HTTPAPI Working Group: The Idempotency-Key HTTP Header Field (Internet-Draft)', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/', kind: 'spec' },
      { title: 'RFC 9110: HTTP Semantics, Idempotent Methods', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec', locator: 'Section 9.2.2' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 12, The End-to-End Argument for Databases' },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
])
