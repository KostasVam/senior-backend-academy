import { code, defineQuestions } from '@/content/define'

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
        text: '`PUT` is idempotent but not safe: repeating the same `PUT` is intended to leave the resource in the same state.',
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
        text: '`PATCH` is idempotent by definition, because RFC 5789 specifies that applying the same patch document twice gives the same result as applying it once.',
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
        text: 'Every idempotent method is also safe, which is why `PUT` and `DELETE` can be prefetched or replayed without any change of server state.',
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
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06', fingerprint: 'ddde8a1fcb992a2d', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against RFC 9110 sections 9.2.1 and 9.2.2 and RFC 5789 section 2.' },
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
  {
    id: 'networking-http-004',
    tags: ['http-caching', 'cache-control', 'cdn', 'rest'],
    difficulty: 'foundational',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Cache-Control headers for four kinds of response',
    prompt:
      'An online shop serves the four responses below through a CDN to browsers. Choose the `Cache-Control` value that matches the requirement written above each response, following RFC 9111.',
    template: {
      language: 'plaintext',
      code: `# 1. A JavaScript bundle whose file name contains a hash of its content.
#    The file at this URL never changes; any cache may keep it for a year.
GET /static/app.3f9a1c.js
HTTP/1.1 200 OK
Cache-Control: {{bundle}}

# 2. The signed-in customer's own profile. The browser may reuse it for
#    60 seconds; the CDN and any other shared cache must not store it.
GET /api/customers/me
HTTP/1.1 200 OK
Cache-Control: {{profile}}

# 3. Current prices. Caches may store the response, but must check with
#    the origin (here using the ETag) every time before reusing it.
GET /api/prices/current
HTTP/1.1 200 OK
ETag: "p-8812"
Cache-Control: {{prices}}

# 4. A one-time payment link with a secret token. No cache, including
#    the browser's, may store this response at all.
GET /api/payment-links/9f2c
HTTP/1.1 200 OK
Cache-Control: {{secret}}`,
    },
    blanks: [
      {
        id: 'bundle',
        options: [
          { id: 'immutable', text: '`public, max-age=31536000, immutable`', rationale: 'Correct. A year of freshness for every cache, and `immutable` (RFC 8246) tells browsers not to revalidate it even on reload. Safe because a new version gets a new URL.' },
          { id: 'no-cache', text: '`no-cache`', rationale: 'Wrong. Caches could store it but would have to revalidate on every use, costing a round trip for a file that never changes.' },
          { id: 'max-age-0', text: '`max-age=0`', rationale: 'Wrong. The response would be stale immediately, so every reuse would need revalidation.' },
          { id: 'private', text: '`private, max-age=31536000`', rationale: 'Wrong. `private` keeps the CDN from storing it, which removes most of the benefit for a static file shared by all users.' },
        ],
        answer: 'immutable',
      },
      {
        id: 'profile',
        options: [
          { id: 'private-60', text: '`private, max-age=60`', rationale: 'Correct. `private` forbids shared caches such as the CDN from storing the response; the browser, a private cache, may reuse it for 60 seconds.' },
          { id: 'public-60', text: '`public, max-age=60`', rationale: 'Wrong. A shared cache could store one customer\'s profile and serve it to another customer requesting the same URL.' },
          { id: 's-maxage', text: '`s-maxage=60`', rationale: 'Wrong. `s-maxage` sets freshness for shared caches, so it invites the CDN to store the personal response, the opposite of the requirement.' },
          { id: 'no-store', text: '`no-store`', rationale: 'Wrong. It satisfies the CDN requirement but also stops the browser from reusing the response for 60 seconds.' },
        ],
        answer: 'private-60',
      },
      {
        id: 'prices',
        options: [
          { id: 'no-cache', text: '`no-cache`', rationale: 'Correct. Despite the name, `no-cache` allows storing the response but forbids using it without successful validation with the origin, here a conditional request with `If-None-Match`, which may return 304.' },
          { id: 'no-store', text: '`no-store`', rationale: 'Wrong. Nothing would be stored, so there would be nothing to revalidate; every request would download the full response.' },
          { id: 'must-revalidate', text: '`must-revalidate`', rationale: 'Wrong. It requires validation only once the response is stale. Without an explicit lifetime a cache may assign a heuristic freshness period and reuse the response unchecked until then.' },
          { id: 'max-age-60', text: '`max-age=60`', rationale: 'Wrong. Caches could reuse the response for 60 seconds without asking the origin.' },
        ],
        answer: 'no-cache',
      },
      {
        id: 'secret',
        options: [
          { id: 'no-store', text: '`no-store`', rationale: 'Correct. `no-store` tells every cache, private or shared, not to store any part of the request or response.' },
          { id: 'no-cache', text: '`no-cache`', rationale: 'Wrong. The response may still be stored, for example on the user\'s disk, as long as it is revalidated before reuse.' },
          { id: 'private', text: '`private`', rationale: 'Wrong. Shared caches would not store it, but the browser cache still could.' },
          { id: 'max-age-0', text: '`max-age=0`', rationale: 'Wrong. It makes the response stale at once but does not forbid storing it.' },
        ],
        answer: 'no-store',
      },
    ],
    explanation:
      'Cache-Control directives answer two separate questions: **who may store** a response, and **for how long it may be reused without asking the origin**.\n\n- `public` / `private`: `private` limits storage to private caches, in practice the browser. Shared caches (CDNs, proxies) must not store it. Personal data is `private` (or `no-store`).\n- `max-age=N`: freshness lifetime in seconds for all caches; `s-maxage=N` overrides it for shared caches only.\n- `no-cache`: may be stored, but **must be validated** with the origin before every reuse. With an `ETag` that is a conditional request answered by `304 Not Modified` when nothing changed, which saves the body but not the round trip.\n- `no-store`: must not be stored anywhere. Use it for secrets and one-time data.\n- `immutable` (RFC 8246): the response will not change during its freshness lifetime, so even a user reload need not revalidate. It pairs with content-hashed URLs, where a new version means a new URL.\n\nThe most common mistake is reading `no-cache` as "do not cache"; that is `no-store`.',
    productionImplications:
      'Wrong cache headers on personal endpoints are a classic data leak: a CDN that stores `/api/customers/me` serves one customer\'s data to others. Default API responses to `private` or `no-store` unless they are explicitly public, and make CDN rules respect origin headers. For static assets, content-hashed file names with a one-year `immutable` lifetime remove revalidation traffic entirely, while the HTML that references them stays `no-cache` so new deployments are picked up. Also set `Vary` correctly when a response depends on request headers such as `Accept-Encoding` or `Accept-Language`.',
    misconceptions: [
      {
        claim: '`Cache-Control: no-cache` means the response is not cached.',
        correction: 'It may be stored, but must be revalidated before each use. `no-store` is the directive that prevents storage.',
      },
      {
        claim: '`private` means the response is encrypted or hidden from intermediaries.',
        correction: 'It only tells shared caches not to store it. Confidentiality in transit comes from TLS.',
      },
    ],
    modelAnswer:
      'The hashed bundle gets public, max-age of a year and immutable, because a new version will have a new URL. The customer profile is private with max-age sixty, so the browser can reuse it but the CDN must not store it. Prices get no-cache, which, despite the name, means store but revalidate every time, here with the ETag. And the payment link gets no-store, so nothing keeps a copy at all. The trap is no-cache versus no-store.',
    followUps: [
      {
        prompt: 'The HTML page that references the hashed bundle: which Cache-Control would you use, and why does it matter for deployments?',
        difficulty: 'intermediate',
        keyPoints: [
          '`no-cache` (or a very short max-age) so every load revalidates the HTML',
          'The HTML points at the new hashed asset URLs after a deployment, so clients pick up new versions immediately',
          'With a long max-age on the HTML, users keep running the old version and old asset URLs must be kept available',
        ],
      },
      {
        prompt: 'A response varies by Accept-Language, and the CDN serves German pages to English users. What is missing and what does fixing it cost?',
        difficulty: 'advanced',
        keyPoints: [
          '`Vary: Accept-Language` tells caches to key the stored response by that request header',
          'Raw Accept-Language values are very diverse, which fragments the cache and lowers the hit ratio',
          'Normalise the header at the CDN to a small set of supported languages, or put the language in the URL',
        ],
      },
    ],
    prerequisites: ['HTTP request and response headers', 'Browser and CDN caches'],
    versions: [{ tech: 'HTTP', range: 'RFC 9111 (2022), RFC 8246 (immutable)' }],
    references: [
      { title: 'RFC 9111: HTTP Caching, Cache-Control', url: 'https://www.rfc-editor.org/rfc/rfc9111', kind: 'spec', locator: 'Section 5.2' },
      { title: 'RFC 8246: HTTP Immutable Responses', url: 'https://www.rfc-editor.org/rfc/rfc8246', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-http-005',
    tags: ['conditional-requests', 'etag', 'optimistic-concurrency', 'http-caching'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Conditional requests and entity tags',
    prompt:
      'A document API supports conditional requests with `ETag`, `If-Match`, `If-None-Match` and `If-Unmodified-Since`. Which statements are **correct** according to RFC 9110? Select all that apply.',
    options: [
      {
        id: 'strong-if-match',
        text: '`If-Match` uses strong comparison, so a weak entity tag such as `W/"v7"` never satisfies it.',
        rationale:
          'Correct. The origin server must use the strong comparison function for `If-Match`, and two entity tags are strongly equal only if neither is weak. Weak tags are meant for cache validation, not for protecting writes.',
      },
      {
        id: 'create-only',
        text: 'A `PUT` with `If-None-Match: *` succeeds only if the target has no current representation, which gives create-only semantics.',
        rationale:
          'Correct. `*` matches any current representation, so the condition is false when the resource exists and the server responds 412. This prevents two clients from both creating the same resource and the second overwriting the first.',
      },
      {
        id: '304-body',
        text: 'A `304 Not Modified` response carries the full representation, so that caches can replace their stored copy and its `ETag`.',
        rationale:
          'Wrong. A 304 response cannot contain content. It tells the cache that its stored representation is still valid and may update stored header fields.',
      },
      {
        id: 'hash-only',
        text: 'An entity tag must be a hash of the response body; a version number or revision counter is not a valid entity tag.',
        rationale:
          'Wrong. An entity tag is an opaque string chosen by the server. A version number or revision id is a common and valid choice, as long as it changes whenever the representation changes.',
      },
      {
        id: 'date-resolution',
        text: 'Because HTTP dates have one-second resolution, `If-Unmodified-Since` cannot detect a second change within the same second; an entity tag does not have this limitation.',
        rationale:
          'Correct. Two updates within one second share the same `Last-Modified` value, so a client holding the first version would wrongly pass the precondition. This is one reason to prefer strong entity tags for concurrency control.',
      },
      {
        id: 'stale-409',
        text: 'When a `PUT` carries an `If-Match` value that no longer matches, the server should apply the update anyway and return `409 Conflict` to warn the client.',
        rationale:
          'Wrong. A failed precondition means the method must not be applied, and the response is `412 Precondition Failed`. Applying it would defeat the purpose of the condition.',
      },
    ],
    answer: ['strong-if-match', 'create-only', 'date-resolution'],
    explanation:
      'Conditional requests serve two purposes with the same headers.\n\n**Cache validation** (`If-None-Match`, `If-Modified-Since` on `GET`): "send the body only if it changed". A match yields `304 Not Modified` with no content, and the cache reuses what it has. Weak comparison is enough here, so weak tags (`W/"..."`), which mean "semantically equivalent", work.\n\n**Concurrency control** (`If-Match`, `If-Unmodified-Since`, and `If-None-Match: *` on writes): "apply this change only if the resource is still in the state I think it is". `If-Match` uses **strong** comparison, so only strong tags, which change with every byte of the representation, can protect writes. A failed condition means the method is not performed, and the server answers `412 Precondition Failed`. `If-None-Match: *` turns a `PUT` into create-if-absent.\n\nEntity tags are **opaque**: the server can use a content hash, a version column or a revision id. Dates are a weaker validator because of their one-second resolution and because clocks and copies can disagree.',
    productionImplications:
      'Strong entity tags derived from a version column give optimistic locking over HTTP almost for free: clients send `If-Match`, the server compares it with the current version in the same transaction as the update, and lost updates disappear. Watch out for intermediaries and frameworks that turn strong tags weak, for example when compressing responses, which silently breaks `If-Match`. Requiring a precondition on updates (428 Precondition Required, RFC 6585) forces clients to use it.',
    misconceptions: [
      {
        claim: 'ETags are only for caching.',
        correction: 'The same mechanism provides optimistic concurrency control for writes through If-Match and If-None-Match.',
      },
      {
        claim: 'A weak ETag is good enough for If-Match.',
        correction: 'If-Match requires strong comparison, so weak tags never match. Use strong tags for resources that clients update.',
      },
    ],
    modelAnswer:
      'If-Match uses strong comparison, so weak tags never satisfy it, which is why write protection needs strong tags. If-None-Match star on a PUT makes it create-only, a 412 if the resource already exists. And dates have one-second resolution, so If-Unmodified-Since can miss two changes in the same second, which tags do not. The others are wrong: a 304 has no body, a tag can be any opaque value such as a version number, and a failed If-Match means the update is not applied and the answer is 412.',
    followUps: [
      {
        prompt: 'How would you implement If-Match on PUT /documents/{id} so that two concurrent updates cannot both succeed?',
        difficulty: 'intermediate',
        keyPoints: [
          'Derive the ETag from a version column that increments on every update',
          'Perform the check and the update atomically: UPDATE ... SET ..., version = version + 1 WHERE id = ? AND version = ?',
          'Zero rows updated means the precondition failed: respond 412, or 404 if the document does not exist',
          'Return the new ETag in the response',
        ],
      },
      {
        prompt: 'Your gateway compresses responses on the fly. What can go wrong with entity tags?',
        difficulty: 'advanced',
        keyPoints: [
          'Compressed and uncompressed representations differ byte for byte, so the same strong tag must not label both',
          'Some servers and proxies weaken the tag or append a suffix when compressing, which breaks If-Match for clients',
          'Make sure tags remain strong and consistent for the representation clients update, or compute them after compression',
        ],
      },
    ],
    prerequisites: ['HTTP caching basics', 'Optimistic locking'],
    versions: [{ tech: 'HTTP', range: 'RFC 9110 (2022)' }],
    references: [
      { title: 'RFC 9110: HTTP Semantics, Validator Fields and Preconditions', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec', locator: 'Sections 8.8 and 13.1' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '0ccebcecff753103', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against RFC 9110 sections 8.8.1, 8.8.3, 8.8.3.2, 13.1.1, 13.1.2, 13.1.4 and 15.4.5.' },
  },
  {
    id: 'networking-http-006',
    tags: ['uri', 'relative-references', 'http-clients', 'python'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Joining a base URL and a path in an API client',
    prompt:
      'An API client builds request URLs from a configured base URL with Python\'s `urllib.parse.urljoin`, which resolves references as described in RFC 3986. What does the program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'urls.py',
        code: code`
          from urllib.parse import urljoin

          BASE = "https://api.example.com/v2"

          print(urljoin(BASE, "orders"))
          print(urljoin(BASE + "/", "orders"))
          print(urljoin(BASE + "/", "/orders"))
          print(urljoin(BASE + "/", "orders/../refunds"))
        `,
        expectedOutput:
          'https://api.example.com/orders\nhttps://api.example.com/v2/orders\nhttps://api.example.com/orders\nhttps://api.example.com/v2/refunds\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '```\nhttps://api.example.com/orders\nhttps://api.example.com/v2/orders\nhttps://api.example.com/orders\nhttps://api.example.com/v2/refunds\n```',
        rationale:
          'Correct. Without a trailing slash, `v2` is the last segment of the base path and is replaced. With the slash, a relative path is appended. A path starting with `/` replaces the whole path, and `..` removes the preceding segment.',
      },
      {
        id: 'always-append',
        text: '```\nhttps://api.example.com/v2/orders\nhttps://api.example.com/v2/orders\nhttps://api.example.com/v2/orders\nhttps://api.example.com/v2/refunds\n```',
        rationale:
          'Wrong. This is how string concatenation with a separator would behave. Reference resolution treats the last segment of a base without a trailing slash as a "file" to replace, and an absolute path as a replacement for the whole path.',
      },
      {
        id: 'absolute-kept',
        text: '```\nhttps://api.example.com/orders\nhttps://api.example.com/v2/orders\nhttps://api.example.com/v2/orders\nhttps://api.example.com/v2/orders/../refunds\n```',
        rationale:
          'Wrong on two lines. A reference beginning with `/` is an absolute path that discards the base path, and dot segments are removed during resolution.',
      },
      {
        id: 'v2-kept',
        text: '```\nhttps://api.example.com/v2/orders\nhttps://api.example.com/v2/orders\nhttps://api.example.com/orders\nhttps://api.example.com/refunds\n```',
        rationale:
          'Wrong. The first line misses that `v2` without a trailing slash is replaced, and the last line removes one segment too many: `orders/..` cancels only `orders`.',
      },
    ],
    answer: 'correct',
    explanation:
      'RFC 3986 resolves a relative reference against a base URI in a way that mirrors directories and files:\n\n1. `urljoin("https://api.example.com/v2", "orders")`: the base path `/v2` has no trailing slash, so `v2` is treated like a file name in the directory `/`, and the reference replaces it: `/orders`.\n2. With the base `/v2/`, the directory is `/v2/`, and `orders` is appended: `/v2/orders`.\n3. `"/orders"` starts with a slash: it is an **absolute path** reference and replaces the entire base path, giving `/orders`.\n4. `"orders/../refunds"` is merged to `/v2/orders/../refunds`, and the dot segments are removed: `..` cancels `orders`, leaving `/v2/refunds`.\n\nThe same rules apply in Java\'s `URI.resolve`, in browsers and in most HTTP client libraries that accept a base URL.',
    productionImplications:
      'This produces a classic production bug: a base URL configured as `https://api.example.com/v2` in one environment and `https://api.example.com/v2/` in another, or paths written with a leading slash, silently drop the version or context path, so requests reach `/orders` instead of `/v2/orders` and fail with 404, or worse, reach an old API that still answers. Normalise configured base URLs to end with a slash, write relative paths without a leading slash, and test URL construction explicitly. Never build paths from user input without encoding, since `..` and `/` change the target.',
    misconceptions: [
      {
        claim: 'Joining a base URL and a path is the same as concatenating them with a slash.',
        correction:
          'Reference resolution replaces the last segment of a base without a trailing slash and discards the base path for references that start with a slash.',
      },
      {
        claim: 'A leading slash on the relative path is harmless.',
        correction: 'It makes the reference an absolute path, which drops any path prefix of the base URL, such as an API version or context path.',
      },
    ],
    modelAnswer:
      'It prints slash orders, slash v2 slash orders, slash orders, and slash v2 slash refunds. Reference resolution follows RFC 3986: without a trailing slash, v2 is treated like a file name and replaced; with the slash it is a directory and the path is appended; a leading slash makes the reference absolute and drops the base path; and dot-dot cancels the preceding segment. In practice I normalise base URLs to end with a slash and write relative paths without a leading slash, because this mismatch silently drops the API version.',
    followUps: [
      {
        prompt: 'A client builds the path as base + "documents/" + name, where name comes from a user. What can go wrong, and how do you build it safely?',
        difficulty: 'advanced',
        keyPoints: [
          'A name containing ../ or / changes the target path after resolution (path traversal on the API)',
          'Characters such as ?, # and % change the query, fragment or encoding',
          'Percent-encode each path segment, including /, with a function meant for segments',
          'Use a URI builder or template that encodes segments, and validate names on the server too',
        ],
      },
    ],
    prerequisites: ['URL structure', 'Relative paths'],
    versions: [{ tech: 'Python', range: '3.5+', note: 'urljoin follows RFC 3986 resolution, including removal of dot segments.' }],
    references: [
      { title: 'RFC 3986: Uniform Resource Identifier (URI), Reference Resolution', url: 'https://www.rfc-editor.org/rfc/rfc3986', kind: 'spec', locator: 'Section 5.2' },
      { title: 'Python documentation: urllib.parse.urljoin', url: 'https://docs.python.org/3/library/urllib.parse.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'networking-http-007',
    tags: ['cors', 'preflight', 'browsers', 'authentication', 'api-gateway'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A browser PUT that never reaches the API',
    prompt:
      'A single-page app served from `https://shop.example` calls an API at `https://api.shop.example`. It sends `PUT /carts/77/items` with `fetch`, a `Content-Type: application/json` header and an `Authorization: Bearer ...` header. In the browser the call fails with a CORS error, while the same request sent with `curl` succeeds. The API applies an authentication filter to every path, and a CORS filter after it.\n\nThe API access log shows the lines below and nothing else for these attempts. Which explanation and fix are right?',
    exhibits: [
      {
        id: 'log',
        kind: 'code',
        language: 'plaintext',
        title: 'api.shop.example access log',
        code: `10:14:03.118 OPTIONS /carts/77/items 401 2ms origin=https://shop.example acr-method=PUT acr-headers=authorization,content-type
10:14:09.402 OPTIONS /carts/77/items 401 1ms origin=https://shop.example acr-method=PUT acr-headers=authorization,content-type`,
      },
    ],
    options: [
      {
        id: 'preflight-auth',
        text: 'The CORS preflight carries no `Authorization` header, so the authentication filter rejects it with 401 and blocks the `PUT`. Answer preflights before authentication.',
        rationale:
          'Correct. Handle preflights in the CORS filter, ahead of authentication. The method and headers make this a request that needs a preflight. The preflight lists `authorization` in `Access-Control-Request-Headers` but does not send its value, and the Fetch standard requires an ok (2xx) status plus the right `Access-Control-Allow-*` headers before the actual request is sent.',
      },
      {
        id: 'wildcard',
        text: 'The API must answer with `Access-Control-Allow-Origin: *`; listing a specific origin is not allowed when an `Authorization` header is sent.',
        rationale:
          'Wrong. A specific origin is always allowed, and is required when credentials such as cookies are included. The log shows the problem earlier: the preflight already fails with 401.',
      },
      {
        id: 'strip-auth',
        text: 'Browsers strip the `Authorization` header from cross-origin `PUT` requests, so the API sees an unauthenticated `PUT` and rejects it. Switch to cookie-based sessions.',
        rationale:
          'Wrong. The log contains no `PUT` at all, only `OPTIONS`. Browsers do send `Authorization` on the actual cross-origin request once the preflight allows that header.',
      },
      {
        id: 'method',
        text: 'CORS only allows `GET`, `HEAD` and `POST` across origins, so the `PUT` is blocked. Change the endpoint to `POST` so that the browser accepts it.',
        rationale:
          'Wrong. Those three methods can be sent without a preflight, if headers allow; any other method is allowed after a successful preflight that lists it in `Access-Control-Allow-Methods`. With `application/json` and `Authorization`, even a `POST` would need a preflight.',
      },
    ],
    answer: 'preflight-auth',
    explanation:
      'CORS is enforced by browsers, which is why `curl` is unaffected. A cross-origin request that uses a method other than `GET`, `HEAD` or `POST`, or headers outside the CORS-safelisted set (`Authorization`, or `Content-Type: application/json`), triggers a **preflight**: an `OPTIONS` request that asks permission, with `Access-Control-Request-Method: PUT` and `Access-Control-Request-Headers: authorization, content-type`.\n\nTwo details of the Fetch standard explain the log:\n\n- A CORS-preflight request **never includes credentials**, and the `Authorization` header is only named, not sent. A filter that demands authentication on every request rejects it.\n- The preflight succeeds only if the CORS check passes **and the status is an ok status** (200 to 299). A 401 is a network error from the browser\'s point of view, so the actual `PUT` is never sent, and the page sees an opaque CORS error.\n\nThe fix is ordering: let the CORS handling answer preflight requests (typically 204 with `Access-Control-Allow-Origin: https://shop.example`, `Access-Control-Allow-Methods: PUT`, `Access-Control-Allow-Headers: authorization, content-type` and a `Access-Control-Max-Age`) before authentication runs, and keep authentication for the actual request.',
    productionImplications:
      'Preflights add a round trip to many browser API calls; `Access-Control-Max-Age` lets browsers cache the permission. Gateways, auth middleware and web application firewalls that treat `OPTIONS` like any other request are a frequent cause of "works in Postman, fails in the browser" incidents. CORS is not an authorization mechanism: it only controls which origins\' scripts may read responses in browsers, so the API still has to authenticate and authorize every actual request. Allow-lists of origins should be exact, not reflected from the request.',
    misconceptions: [
      {
        claim: 'CORS protects the API from unauthorized clients.',
        correction:
          'It is enforced only by browsers, to protect users from other sites\' scripts. Any non-browser client ignores it, so authentication and authorization remain necessary.',
      },
      {
        claim: 'The preflight request carries the same headers, including Authorization, as the real request.',
        correction:
          'It names the requested headers in Access-Control-Request-Headers but does not include credentials, so it must be answered without authentication.',
      },
    ],
    modelAnswer:
      'The log only has OPTIONS requests, so the browser never got past the preflight. A PUT with JSON and an Authorization header needs a preflight, and the preflight never carries credentials; it only lists the headers it wants to send. Our authentication filter runs first and answers 401, and the Fetch standard requires a 2xx for a successful preflight, so the browser stops there. curl does not do CORS, which is why it works. The fix is to let the CORS filter answer preflights before authentication, with the exact allowed origin, method and headers and a max-age, and keep authentication on the real request.',
    followUps: [
      {
        prompt: 'The SPA switches from bearer tokens to an HttpOnly session cookie. What has to change in the CORS configuration and in the API\'s defences?',
        difficulty: 'advanced',
        keyPoints: [
          'fetch must use credentials: "include", and the API must return Access-Control-Allow-Credentials: true',
          'Access-Control-Allow-Origin must then be the exact origin, not *',
          'Cookies are sent automatically, so cross-site request forgery becomes relevant: SameSite cookies, and CSRF tokens or origin checks for state-changing requests',
          'Keep the origin allow-list exact; reflecting any Origin with credentials allowed lets any site read users\' data',
        ],
      },
    ],
    prerequisites: ['Same-origin policy', 'HTTP methods and headers'],
    versions: [{ tech: 'Fetch Standard', range: 'WHATWG living standard', note: 'Defines the CORS protocol and preflight; browsers implement it.' }],
    references: [
      { title: 'WHATWG Fetch Standard: CORS-preflight fetch', url: 'https://fetch.spec.whatwg.org/', kind: 'spec', locator: 'Sections 3.3 and 4.8' },
      { title: 'MDN Web Docs: Cross-Origin Resource Sharing (CORS)', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'networking-http-008',
    tags: ['status-codes', 'problem-details', 'api-evolution', 'observability', 'rest'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Moving an API that answers every error with 200 OK to proper status codes',
    prompt:
      'A payments company exposes an account API to about sixty partners. Every response, including failures, is `200 OK` with a body like `{"success": false, "errorCode": "INSUFFICIENT_FUNDS", "message": "..."}`. The SRE team cannot see error rates at the gateway, a partner\'s caching proxy once served a stored error response, and new partners keep asking why their HTTP library reports success for failed calls.\n\nYou are asked to fix this. Explain why it matters, what the target contract looks like, and how you migrate without breaking the existing partners.',
    rubric: [
      { id: 'why', text: 'Explains why status codes matter beyond style: clients, libraries, retries, caches, gateways and monitoring all act on the status code, not on the body', weight: 2, level: 'must' },
      { id: 'mapping', text: 'Defines a deliberate mapping, for example 400 or 422 for invalid input, 401 and 403 for authentication and authorization, 404, 409 for state conflicts, 429 with Retry-After, and 5xx only for server-side failures', weight: 3, level: 'must' },
      { id: 'problem-details', text: 'Uses a standard, machine-readable error body such as RFC 9457 problem details, keeping a stable error code that clients branch on', weight: 2, level: 'must' },
      { id: 'breaking', text: 'Recognises that changing status codes is a breaking change for clients that only inspect the body, and plans an opt-in or versioned rollout', weight: 3, level: 'must' },
      { id: 'telemetry', text: 'Measures which partners use which behaviour, communicates a timeline with deprecation signals, and supports partners through the migration', weight: 2, level: 'senior' },
      { id: 'business-errors', text: 'Discusses the hard cases, such as whether a declined payment or insufficient funds is a 4xx error or a successful response describing a business outcome, and decides consistently', weight: 2, level: 'senior' },
      { id: 'enforce', text: 'Enforces the contract centrally: shared error handling, OpenAPI documentation of error responses, linting and contract tests', weight: 1, level: 'senior' },
      { id: 'slo', text: 'Connects the change to observability: SLIs on 5xx at the gateway, separate tracking of 4xx by type, alerts that now mean something', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Switches every endpoint to new status codes in one release without telling partners',
      'Maps validation errors to 500',
      'Removes the error code from the body, leaving clients to parse messages',
      'Returns stack traces or internal details in error responses',
      'Treats the issue as cosmetic and leaves it as it is',
    ],
    explanation:
      '**Why it matters.** HTTP intermediaries and clients act on the status line. Monitoring counts 5xx as failures; client libraries throw on 4xx and 5xx; typical retry policies retry 5xx and 429 but not other 4xx (HTTP itself does not require this); caches may store a 200 response and serve it again, even when its body describes an error. With everything as 200, failures are invisible to all of them, and every partner must write custom parsing.\n\n**Target contract.** Use status codes for the class of outcome and a structured body for the detail:\n\n- `400` malformed request, `422` well-formed but semantically invalid, `401` and `403` for authentication and authorization, `404` unknown resource, `409` conflict with resource state, `429` rate limited with `Retry-After`, `503` temporarily unavailable, `500` unexpected server failure.\n- Body as RFC 9457 problem details (`application/problem+json`) with `type`, `title`, `status`, `detail`, plus an extension member such as `code: "INSUFFICIENT_FUNDS"` that clients can branch on safely.\n- Decide the hard cases explicitly. Insufficient funds is commonly a 4xx (422 or 409) because the requested operation was not carried out; a payment that was processed and declined by an issuer may be better modelled as a `201` for a payment resource whose state is `DECLINED`. Either choice is defensible if it is documented and consistent.\n\n**Migration.** Existing partners may check only `success` in the body and treat non-2xx as a transport failure, triggering retries or alarms, so this is a breaking change. Options: a new API version or media type that partners opt into; or a request header to opt in, followed by changing the default at a date announced well in advance. Keep the old body fields alongside the problem details during the transition. Measure per partner which mode they use, send `Deprecation` and `Sunset` headers on the old behaviour, and contact the partners who have not moved.',
    productionImplications:
      'After the migration, gateway dashboards can show a real error rate and the team can define an availability SLI on 5xx. Expect a visible jump in 4xx rates, which were always there; tag 4xx by error code so that a partner\'s bug and a real problem in your validation are distinguishable. A central error-handling component (for example an exception handler in the web framework) that produces problem details keeps new endpoints consistent, and contract tests stop regressions to 200-with-error.',
    misconceptions: [
      {
        claim: 'Status codes are a stylistic choice, as long as the body is clear.',
        correction:
          'Retries, caching, client exception handling, gateways and monitoring rely on the status code. Hiding errors in a 200 body disables all of them.',
      },
      {
        claim: 'Changing status codes is backwards compatible because the body still contains the error code.',
        correction:
          'Clients that treat any non-2xx response as a transport failure will now behave differently, for example retrying or discarding the body. It needs an opt-in or versioned rollout.',
      },
    ],
    modelAnswer:
      'It matters because everything between us and the partner acts on the status code: gateways count 5xx, libraries throw on errors, typical retry logic retries 5xx and 429, caches may store 200s. With everything as 200, none of that works and every partner hand-parses our body.\n\nThe target is a clear mapping: 400 or 422 for bad input, 401 and 403, 404, 409 for state conflicts, 429 with Retry-After, and 5xx only when we fail. The body becomes RFC 9457 problem details with a stable machine-readable code, so INSUFFICIENT_FUNDS stays a code clients can branch on. I would settle the business cases explicitly, for example insufficient funds as a 422.\n\nBut for existing partners this is a breaking change, since some treat any non-2xx as a network failure. So I would ship it as an opt-in, through a new version or a header, keep the old fields in the body during the transition, measure which partners use which mode, announce a date with Deprecation and Sunset headers, and work through the stragglers. Then I enforce it centrally with shared error handling and contract tests, and the SRE team finally gets an error rate that means something.',
    followUps: [
      {
        prompt: 'A partner\'s client retries every non-2xx response three times. What happens when you switch them to 4xx responses, and what do you do about it?',
        difficulty: 'advanced',
        keyPoints: [
          'Validation and business errors get retried pointlessly, tripling error traffic from that partner',
          'If an operation is not idempotent, retries after ambiguous failures can duplicate effects; idempotency keys protect against that',
          'Document which codes are retryable (429, 503, some 5xx) and send Retry-After',
          'Work with the partner before switching them; use the opt-in so they move when their client is fixed',
        ],
        modelAnswer:
          'Their 4xx responses would be retried three times, so validation errors become four requests each, and anything non-idempotent becomes a risk if a 5xx was ambiguous. Our side is protected by idempotency keys on the writes, but the real fix is communication: our documentation lists exactly which codes are retryable, 429 and 503 with Retry-After and some 5xx, and that 4xx are final. Because the change is opt-in, that partner stays on the old behaviour until their client is fixed, and our per-partner telemetry tells us when they switch.',
      },
      {
        prompt: 'Should a card payment declined by the issuer be an HTTP error at all?',
        difficulty: 'expert',
        keyPoints: [
          'If the API creates a payment resource that records the attempt, the request succeeded: 201 with a resource whose status is DECLINED',
          'If the operation was not performed because the request cannot be honoured, a 4xx such as 422 communicates that (402 is reserved by RFC 9110 and has no standard meaning, so it is a weaker choice)',
          'The choice depends on whether the decline is an outcome to persist and query later or a rejection of the request',
          'Consistency across endpoints and clear documentation matter more than the specific choice',
        ],
        modelAnswer:
          'It depends on what the request means. If POST payments creates a payment attempt that we store, and the issuer declines it, the request itself succeeded: I would return 201 with a payment whose status is declined and a decline reason, and the partner can fetch it later. If instead the API is a command that was simply not carried out, a 4xx such as 422 is fair. For a payments API I prefer the first, because declines are normal business outcomes that need an audit trail, and treating them as errors inflates error metrics with things that are not failures of our system.',
      },
    ],
    prerequisites: ['HTTP status code classes', 'API versioning'],
    versions: [{ tech: 'HTTP', range: 'RFC 9110 (2022), RFC 9457 (2023)', note: 'RFC 9457 obsoletes RFC 7807 for problem details.' }],
    references: [
      { title: 'RFC 9110: HTTP Semantics, Status Codes', url: 'https://www.rfc-editor.org/rfc/rfc9110', kind: 'spec', locator: 'Section 15' },
      { title: 'RFC 9457: Problem Details for HTTP APIs', url: 'https://www.rfc-editor.org/rfc/rfc9457', kind: 'spec', locator: 'Section 3, The Problem Details JSON Object' },
      { title: 'RFC 8594: The Sunset HTTP Header Field', url: 'https://www.rfc-editor.org/rfc/rfc8594', kind: 'spec', locator: 'Section 3, The Sunset HTTP Response Header Field' },
      { title: 'RFC 9745: The Deprecation HTTP Response Header Field', url: 'https://www.rfc-editor.org/rfc/rfc9745', kind: 'spec', locator: 'Section 2, The Deprecation HTTP Response Header Field' },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'rubric', 'explanation'], limitations: 'Status code and header semantics were read against RFCs. Migration strategy and business-error modelling are judgement, read for balance only.', fingerprint: 'c1442ff9618d3bf5' },
  },
  {
    id: 'networking-http-009',
    tags: ['rest', 'resource-design', 'uri-design', 'statelessness', 'post'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which of these designs follow resource-oriented REST',
    prompt:
      'A team designs the HTTP API of an order service and reviews seven proposals against the usual rules of resource-oriented REST: URIs name resources, methods carry the meaning of the operation, requests are self-contained, and unsafe operations never use `GET`. Select **all** the proposals that fit these rules.',
    options: [
      {
        id: 'post-collection',
        text: '`POST /orders` with a JSON body creates an order. The server answers `201 Created` with a `Location` header holding the URI of the new order, for example `/orders/981`.',
        rationale:
          'Correct. A collection resource receives new members by `POST`, the server picks the identifier, and `201` with `Location` tells the client where the new resource is (RFC 9110, `201 Created`).',
      },
      {
        id: 'sub-collection',
        text: '`GET /customers/17/orders?status=open` returns the open orders of customer 17.',
        rationale:
          'Correct. A nested path names a collection that belongs to a customer, and a query parameter filters it. `GET` is safe and cacheable, and a client could bookmark the URI.',
      },
      {
        id: 'action-resource',
        text: '`POST /orders/981/cancellation` cancels an order that has not shipped, and answers `409 Conflict` if it has shipped.',
        rationale:
          'Correct. A state change that is not plain create, replace or delete is commonly modelled as creating a sub-resource that represents the action. It uses an unsafe method and gives the outcome a status code.',
      },
      {
        id: 'get-cancel',
        text: '`GET /orders/981/cancel` cancels the order, so that a partner can call it from a link or a browser.',
        rationale:
          '`GET` is defined as safe: clients, crawlers, prefetchers and caches may call it freely. A `GET` that changes state will be triggered by tools that never meant to cancel orders.',
      },
      {
        id: 'verb-uri',
        text: '`POST /getOrder` with `{ "id": 981 }` reads an order, because `POST` accepts a body and so avoids long query strings.',
        rationale:
          'This is RPC style tunnelled through `POST`. The URI names an operation, not a resource, and the read cannot be cached or safely retried by intermediaries, because `POST` is not safe or idempotent.',
      },
      {
        id: 'server-side-selection',
        text: '`PUT /selection` stores the order id the user is working on in the server\'s memory, and `GET /selection/details` returns the details of that stored order.',
        rationale:
          'The meaning of the second request depends on state the server kept from an earlier request, which breaks statelessness: any other instance, or the same instance after a restart, would answer differently. Put the id in the URI instead.',
      },
      {
        id: 'put-whole-collection',
        text: 'To add one order, the client sends `PUT /orders` with the full array of all existing orders plus the new one.',
        rationale:
          'Replacing the whole collection to add one member sends large bodies and loses orders created by other clients in the meantime. `POST` to the collection adds one member without touching the others.',
      },
    ],
    answer: ['post-collection', 'sub-collection', 'action-resource'],
    explanation:
      'REST models an API as **resources** identified by URIs and manipulated through a **uniform interface**: the same few methods, with the same meaning, on every resource (Fielding, Section 5.1.5). In practice that gives these rules. URIs are nouns (`/orders`, `/orders/981`, `/customers/17/orders`), not verbs. The method says what happens: `GET` reads (safe), `POST` creates a member or triggers processing, `PUT` replaces, `PATCH` modifies partly and `DELETE` removes. A `POST` that creates something returns `201 Created` and a `Location` header (RFC 9110, Section 15.3.2). Requests are **stateless**: each carries everything needed to understand it, so any server instance can answer and responses can be cached. Operations that do not map onto create, read, replace and delete are usually modelled as a resource for the action, such as `/orders/981/cancellation`. Fielding\'s full style also includes hypermedia (links that tell the client what it can do next), which many "REST" APIs omit; the rules above are what most teams mean by a RESTful API.',
    productionImplications:
      'Consistent resource modelling is what lets generic infrastructure work: caches and CDNs may cache `GET`, gateways and clients may retry safe and idempotent methods, and monitoring can group traffic by method and route template. A `GET` with side effects gets triggered by link prefetching and crawlers. State kept in server memory between requests makes horizontal scaling and rolling deployments painful, which is why sessions often move into a shared store. Pick a convention, such as plural nouns and `POST` sub-resources for actions, write it down, and enforce it in review.',
    misconceptions: [
      {
        claim: 'REST means JSON over HTTP with a URL per entity.',
        correction: 'The style is defined by constraints: a uniform interface, statelessness, cacheability and layered intermediaries. JSON and nice URIs are habits, not the definition.',
      },
      {
        claim: 'Every operation must map to create, read, update or delete.',
        correction: 'Operations such as cancelling or approving are usually modelled as a sub-resource or a state transition. What matters is that the method has its HTTP meaning and the URI names a thing.',
      },
    ],
    modelAnswer:
      'The first three. Creating through POST on the collection, with 201 and a Location header, is the standard pattern. A nested collection with a filter query is a clean read. And cancellation as a POST to a sub-resource is a common way to model an action, with 409 when the order is no longer cancellable. The GET that cancels breaks safety, so prefetchers and crawlers could cancel orders. The getOrder endpoint is RPC over POST and loses caching. The selection endpoints rely on server memory between requests, which breaks statelessness. And replacing the whole collection to add one order is both wasteful and racy.',
    followUps: [
      {
        prompt: 'A partner asks for "all orders from the last week plus the customer name of each in one call". How do you extend the API without breaking the resource model?',
        difficulty: 'advanced',
        keyPoints: [
          'Keep resources as they are and add filter parameters on the collection',
          'Offer an expansion parameter, an embedded representation or a purpose-built read resource, rather than a verb endpoint',
          'Mention the trade-off with over-fetching, and GraphQL or a backend for the frontend as alternatives for consumers with very different needs',
        ],
      },
    ],
    prerequisites: ['HTTP methods and status codes', 'Idempotency'],
    versions: [],
    references: [
      {
        title: 'Fielding, Architectural Styles and the Design of Network-based Software Architectures',
        url: 'https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm',
        kind: 'paper',
        locator: 'Section 5.1.5, Uniform Interface',
      },
      {
        title: 'RFC 9110: HTTP Semantics',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 9.2.1 (safe methods), Section 15.3.2 (201 Created)',
      },
    ],
    hints: ['For each proposal ask: does the URI name a thing, is the method used with its HTTP meaning, and does the request depend on hidden server state?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Claims read against RFC 9110 (safe methods 9.2.1, 201 Created 15.3.2) and Fielding 5.1.5. Whether an action sub-resource is the best style is a convention, labelled as such in the item. Not verified: caching and CDN remarks.', fingerprint: 'e4fbb1b1774921f3' },
  },
  {
    id: 'networking-http-010',
    tags: ['cookies', 'set-cookie', 'secure', 'httponly', 'samesite', 'domain', 'path', 'max-age'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'The Set-Cookie attribute for each requirement',
    prompt:
      'An application at `www.shop.example` sets its session cookie with a `Set-Cookie` header. Match each requirement with the attribute or attribute setting that meets it **most directly**. Two entries on the right are not used.',
    left: [
      { id: 'tls-only', text: 'The browser must not send the cookie over a plain `http://` connection.' },
      { id: 'no-js', text: 'Scripts running in the page, for example injected by cross-site scripting, must not be able to read the cookie.' },
      { id: 'cross-site', text: 'The browser must not attach the cookie to a cross-site `POST` that another website triggers.' },
      { id: 'thirty-minutes', text: 'The cookie should be discarded 30 minutes after it is set, even if the browser stays open.' },
      { id: 'subdomains', text: 'The cookie must also be sent to `api.shop.example`, not only to `www.shop.example`.' },
      { id: 'one-path', text: 'The cookie should only be sent with requests whose path starts with `/checkout`.' },
    ],
    right: [
      { id: 'secure', text: '`Secure`' },
      { id: 'httponly', text: '`HttpOnly`' },
      { id: 'samesite', text: '`SameSite=Lax` (or `Strict`)' },
      { id: 'maxage', text: '`Max-Age=1800`' },
      { id: 'domain', text: '`Domain=shop.example`' },
      { id: 'path', text: '`Path=/checkout`' },
      { id: 'samesite-none', text: '`SameSite=None`' },
      { id: 'maxage-zero', text: '`Max-Age=0`' },
    ],
    pairs: {
      'tls-only': 'secure',
      'no-js': 'httponly',
      'cross-site': 'samesite',
      'thirty-minutes': 'maxage',
      subdomains: 'domain',
      'one-path': 'path',
    },
    explanation:
      'A cookie is a name and value that the server sets with `Set-Cookie` and the browser returns in a `Cookie` header on matching requests (RFC 6265). Attributes control when it is sent and who can read it. **`Secure`** restricts it to secure transports such as HTTPS. **`HttpOnly`** hides it from scripts (`document.cookie`), which limits what an XSS flaw can steal but does not stop requests from being made. **`SameSite`** (`Strict`, `Lax` or `None`) controls whether the cookie is sent with cross-site requests; `Lax` sends the cookie on same-site requests and on cross-site top-level navigations that use a safe method such as `GET` (following a link), but not on cross-site subrequests or cross-site `POST` requests; `SameSite` is not defined in RFC 6265 and is documented by browser vendors (MDN). **`Max-Age`** gives a lifetime in seconds (and takes precedence over `Expires`); without either, the cookie is a session cookie that goes when the browser session ends. **`Domain`** widens the cookie to the named domain and its subdomains; without it, the cookie goes only to the host that set it. **`Path`** limits it to a path prefix. `SameSite=None` is the opposite of the requirement, and `Max-Age=0` deletes the cookie at once.',
    productionImplications:
      'Session cookies in production normally combine `Secure; HttpOnly; SameSite=Lax` with a `Path` of `/` and no `Domain`, so that only the issuing host receives them. A `Domain` attribute is a conscious widening: every subdomain, including a forgotten or compromised one, can then read and overwrite the cookie. `Path` is not a security boundary, because scripts on the same origin can reach other paths. Cookies are sent with every matching request, so large or numerous cookies add bytes to each call, including to static assets. Behind a TLS-terminating proxy, make sure the application knows the request was secure, or frameworks may omit the `Secure` attribute.',
    misconceptions: [
      {
        claim: '`HttpOnly` protects the cookie from cross-site request forgery.',
        correction: '`HttpOnly` only stops scripts from reading the cookie. The browser still attaches it to requests, so forged requests still carry it; `SameSite` and anti-CSRF tokens address that.',
      },
      {
        claim: 'Without a `Domain` attribute the cookie is sent to all subdomains.',
        correction: 'Without `Domain` the cookie is host-only and goes just to the host that set it. Setting `Domain` makes it available to that domain and its subdomains.',
      },
    ],
    modelAnswer:
      'Secure for HTTPS-only, HttpOnly to keep scripts away from the cookie, SameSite=Lax to keep it off cross-site POSTs, Max-Age=1800 for a thirty minute lifetime, Domain=shop.example to share it with api.shop.example, and Path=/checkout to restrict it to that path. SameSite=None is the opposite of what I need, and Max-Age=0 would delete the cookie. For a session cookie I would normally set Secure, HttpOnly and SameSite=Lax and leave Domain off so that only the issuing host gets it.',
    followUps: [
      {
        prompt: 'Why is setting `Domain=shop.example` on a session cookie a decision that needs justification?',
        difficulty: 'advanced',
        keyPoints: [
          'Every subdomain receives the cookie, including ones run by other teams or abandoned ones that can be taken over',
          'A subdomain can also set or overwrite a cookie for the parent domain, which enables session fixation',
          'Prefer host-only cookies, and share sessions through a token exchange when subdomains must cooperate',
        ],
      },
    ],
    prerequisites: ['HTTP request and response headers'],
    versions: [
      { tech: 'Browsers', range: 'current', note: 'SameSite is documented by browser vendors; RFC 6265 does not define it, and some browsers treat a cookie without a SameSite attribute as Lax (MDN).' },
    ],
    references: [
      {
        title: 'RFC 6265: HTTP State Management Mechanism',
        url: 'https://www.rfc-editor.org/rfc/rfc6265',
        kind: 'spec',
        locator: 'Section 4.1.2 (attributes) and Section 5.2.3 (Domain)',
      },
      {
        title: 'MDN: Set-Cookie header',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie',
        kind: 'official',
      },
    ],
    hints: ['Which attribute is about who can read the cookie, which about when it is sent, and which about how long it lives?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Attributes read against RFC 6265 4.1.2 and 5.2.3 and MDN Set-Cookie (Lax, None needs Secure, Max-Age over Expires). Not verified: browser defaults for a missing SameSite attribute, which vary by version.', fingerprint: '7d0b526ab21c8c45' },
  },
  {
    id: 'networking-http-011',
    tags: ['sessions', 'cookies', 'session-store', 'sticky-sessions', 'statelessness'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Users randomly logged out behind a load balancer',
    prompt:
      'A web application authenticates users with a server-side session: after login the server creates a random session id, keeps the user id and the cart in the memory of the instance that handled the login, and sets the cookie `sid=<random id>`. The service was moved from one instance to three, behind a round-robin load balancer without session affinity. Since then, users report that they are logged in on one page and logged out on the next, and that their cart is empty at random. The cookie is present in every request.\n\nWhich explanation and fix are correct?',
    options: [
      {
        id: 'shared-store',
        text: 'The cookie holds only an id, and the data lives in the memory of the instance that created the session, so other instances find nothing. Keep sessions in a shared store such as Redis; affinity is only a stopgap.',
        rationale:
          'Correct. The browser sends the identifier to whichever instance the balancer picks, and only one instance holds the state behind it. A shared session store removes the dependency on a particular instance; affinity hides the problem and still loses sessions when that instance restarts.',
      },
      {
        id: 'cookie-lifetime',
        text: 'The cookie expires too early, because its lifetime is shorter than the length of a visit. Raise its `Max-Age` so that the browser keeps sending it on every later request.',
        rationale:
          'The cookie is present in every request, so expiry is not the cause. The identifier reaches the server; it just does not match any session held by that instance.',
      },
      {
        id: 'secure-attribute',
        text: 'The browser drops the cookie between requests, because it lacks protective attributes. Add the `Secure` and `SameSite` attributes so that the browser keeps it and sends it each time.',
        rationale:
          'Those attributes control when a cookie is sent, and the cookie is already being sent. Adding them would not change which instance holds the session.',
      },
      {
        id: 'longer-ids',
        text: 'The session ids collide between instances, because each instance generates its own and two users can get the same one. Use longer random identifiers so that collisions stop.',
        rationale:
          'A collision of identifiers drawn from a large random space is not plausible, and it would show up as users seeing someone else\'s data, not as a missing session. The identifier is fine; the state is in the wrong place.',
      },
    ],
    answer: 'shared-store',
    explanation:
      'A **session** is server-side state that is linked to a client by an identifier. The cookie carries only the **session id**, an unguessable random value; the user id, cart and other data stay on the server, keyed by that id. With one instance this is invisible. With several instances behind a balancer, the instance that receives a request must be able to find the state for the id. If the state is in one instance\'s memory, only requests that reach that instance succeed, which looks like random logouts and empty carts. There are three ways out: put the state in a **shared store** (a cache such as Redis, or a database) so every instance can load it; use **sticky sessions** (affinity) so that the balancer sends a client to the same instance, which still loses the session if that instance restarts or is scaled in; or move the state into the **client**, as a signed token, which removes the server lookup but makes revocation and size harder.',
    productionImplications:
      'Session state in process memory ties users to one instance, so deployments, autoscaling and crashes log people out. A shared store makes instances interchangeable, and it becomes a dependency: size it, give it a timeout and decide what happens when it is down. Expire sessions with an idle timeout and an absolute timeout, and keep session payloads small, because every request loads them. When state is small and immutable, a signed token avoids the lookup, at the cost of harder revocation.',
    misconceptions: [
      {
        claim: 'A session cookie contains the user\'s session data.',
        correction: 'In server-side sessions the cookie holds only an identifier. The data stays on the server. (Cookie-based stateless sessions store the data in the cookie itself, signed, which is a different design.)',
      },
      {
        claim: 'Sticky sessions make an application stateless.',
        correction: 'Affinity only routes a client to the instance that holds its state. The application is still stateful, and the state is lost when the instance goes away.',
      },
    ],
    modelAnswer:
      'The cookie only carries an id, and the state behind it is in one instance\'s memory. With round robin, two thirds of the requests land on an instance that has never heard of the id, which looks like a logout or an empty cart. The proper fix is a shared session store such as Redis, so that every instance can load the session. Affinity at the balancer is a stopgap that still loses sessions on restarts and uneven load. I would also set idle and absolute timeouts and decide what happens if the store is unreachable.',
    followUps: [
      {
        prompt: 'Your team proposes signed tokens stored in a cookie, with no server state. What do you gain and what do you lose?',
        difficulty: 'advanced',
        keyPoints: [
          'Gain: no shared store and no lookup per request, so instances stay interchangeable',
          'Lose: immediate revocation, because a valid token stays valid until it expires, and a hard limit on how much data fits in a cookie',
          'Usual compromise: short-lived tokens plus a revocation list, or server-side sessions where revocation matters',
        ],
      },
    ],
    prerequisites: ['Cookies', 'Load balancing'],
    versions: [],
    references: [
      {
        title: 'RFC 6265: HTTP State Management Mechanism',
        url: 'https://www.rfc-editor.org/rfc/rfc6265',
        kind: 'spec',
        locator: 'Section 8.4, Session Identifiers',
      },
      {
        title: 'OWASP Session Management Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    hints: ['Where does the data behind the id live, and which instance does the next request reach?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Session id as key, shared store versus affinity, read against RFC 6265 8.4 and the OWASP session cheat sheet. Not verified: Redis operational advice and the signed-token follow-up, which is judgement.', fingerprint: '7f033ae5d85f1507' },
  },
])
