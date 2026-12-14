import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'distributed-sagas-and-workflow-recovery',
    title: 'Sagas: compensation, recovery states and failed compensations',
    objectives: [
      {
        concept: 'sagas-and-compensation',
        objective: 'saga-model',
      },
      {
        concept: 'sagas-and-compensation',
        objective: 'saga-recovery',
      },
      {
        concept: 'sagas-and-compensation',
        objective: 'saga-style',
      },
    ],
    level: 3,
    prerequisites: ['transactional-outbox', 'idempotency'],
    minutes: 40,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['transactional-outbox', 'idempotency'],
      },
      {
        id: 'sagas-explained',
        type: 'explanation',
        title: 'A saga: local transactions, compensations and no isolation',
        depths: {
          refresher:
            "- A **saga** is a sequence of local transactions in different services. Each completed step has a **compensating action** that undoes it semantically if a later step fails.\n- It gives atomicity in the eventual sense (all steps done, or all completed steps compensated) and **no isolation**: other requests see intermediate states.\n- The saga's **state is persisted** before each step, and commands leave through an outbox, so a crash resumes instead of forgetting.\n- Steps and compensations are **idempotent** and retried until they succeed. A compensation that cannot succeed goes to a person.\n- Steps are ordered so that **compensatable** ones come first, then the **pivot** (the point of no return), then **retriable** ones that only move forward.\n- **Orchestration** puts the flow in one place; **choreography** spreads it over services reacting to each other's events.",
          foundational:
            "When one operation changes data owned by several services, there is usually no transaction that spans them: each service has its own database, and some participants are external systems. Two-phase commit across them is rarely available, and it blocks prepared participants, holding their locks, while the coordinator is unavailable. A **saga**, a term from a 1987 paper by Garcia-Molina and Salem about long-lived transactions, splits the operation into local transactions that each commit on their own. For every step that can be undone, it defines a **compensating action**: release a hold, void an authorization, cancel a subscription.\n\n**A compensation is not a rollback.** The step it undoes committed long ago and may already have been seen by others. The compensation is a new business operation, visible in the history, and it can fail like any other call. A refund is not an erased charge; the customer sees both.\n\n**No isolation.** Between the first step and the last, other requests can see the intermediate state: a seat that is held, a payment that is authorized but not captured. Sagas manage this with explicit pending states (a hold rather than a sale), with holds that expire, and with conditional updates that check a state has not changed underneath them.\n\n**Durable state.** The saga is a state machine whose current state is stored before each step, together with the command for the next step in an outbox. If the process that runs it dies, another picks up the stored state and continues. This is what the naive version lacks: a request handler that calls four services in a row has no memory, so a crash halfway leaves work that nothing will finish or undo.\n\n**Retries until success.** Every step and every compensation carries an idempotency key derived from the saga id, so a retry after a timeout is recognised. They are retried with backoff until they succeed. A timeout is an unknown outcome, not a failure: the saga first finds out whether the step happened. A compensation that keeps failing past a deadline becomes a task for a person, with the saga's recorded history as context. Expiring holds and periodic reconciliation are the backstops.\n\n**Order the steps.** Steps that are easy to compensate come first. The **pivot** is the step after which the saga will not turn back; steps after it must be ones that can be retried until they succeed. Effects that cannot be withdrawn, such as an e-mail to a customer, belong after the pivot. Where the pivot sits depends on what is irreversible in the domain: in the ferry saga below it is telling the customer the booking is confirmed; in the order-management design cancellation stays possible until dispatch, so capture at shipment is the pivot.\n\n**Orchestration or choreography.** An orchestrator is one component that tells each service what to do next and owns the state; the flow is visible in one place and easy to change, at the cost of a central component. In choreography each service reacts to the previous one's events; there is no central component, but the flow exists only as the sum of many handlers, which makes it hard to see where a given operation stands and hard to change. Few participants and one owning team favour orchestration; loosely related reactions owned by different teams favour choreography.\n\n**Workflow engines** persist the state of each step for you and resume after a crash. Some (Temporal, for example) do it by recording an event history and replaying the workflow code, which therefore has to be deterministic. They remove plumbing, not the design work: compensations, idempotency and the pivot are still yours.",
        },
        simplifications: [
          'Nested sagas, parallel forward steps and versioning of in-flight workflows are left out.',
          "The terms compensatable, pivot and retriable follow Chris Richardson's Microservices Patterns; other sources use different names.",
        ],
      },
      {
        id: 'saga-states',
        type: 'diagram',
        title: 'A ferry booking saga, step by step',
        purpose:
          'Notice where the pivot is. Everything above it can be undone quietly; everything below it must be retried until it succeeds, because the customer has been told the booking is confirmed.',
        exhibit: {
          id: 'ferry-saga',
          kind: 'table',
          title: 'Booking a car and a cabin on a ferry (illustrative)',
          columns: ['Step', 'Action', 'Compensation', 'Kind'],
          rows: [
            [1, 'Hold deck space for the car (expires in 15 minutes)', 'Release the deck hold', 'compensatable'],
            [2, 'Hold a cabin (expires in 15 minutes)', 'Release the cabin hold', 'compensatable'],
            [3, 'Authorize the card', 'Void the authorization', 'compensatable'],
            [4, 'Confirm the booking and issue the ticket', 'none: the customer has been told', 'pivot'],
            [5, 'Capture the payment', 'none: retried until it succeeds', 'retriable'],
            [6, 'Send the e-ticket', 'none: retried until it succeeds', 'retriable'],
          ],
          caption: 'Illustrative design; not measured. Holds expire as a backstop for a saga that never finishes.',
        },
        alt: 'A table of six steps. Steps 1 to 3 hold deck space, hold a cabin and authorize the card; each has a compensation (release, release, void) and is compensatable. Step 4 confirms the booking and issues the ticket; it has no compensation and is the pivot. Steps 5 and 6 capture the payment and send the e-ticket; they have no compensation and are retried until they succeed.',
      },
      {
        id: 'worked-recovery',
        type: 'worked-example',
        title: 'Worked example: a refused confirmation and a void that times out',
        problem:
          'In the ferry saga above, the card is authorized, but confirming the booking (step 4) is refused: the sailing has just been cancelled for weather. Payments is overloaded and every call to void the authorization times out for 20 minutes. Write what the orchestrator does from the refusal until the saga is finished, and what changes if the authorization itself had timed out.',
        assumptions: [
          'The orchestrator stores the saga state in its own database and sends commands through an outbox.',
          'Every service deduplicates commands on a request id and returns the first outcome for a repeat.',
          'Deck and cabin holds expire after 15 minutes; a card authorization expires after several days.',
        ],
        steps: [
          {
            text: 'On the refusal, the orchestrator records the state COMPENSATING with the compensations owed: void the authorization, release the cabin, release the deck space. It tells the customer at once that the sailing was cancelled and that the hold on the card will be released.',
            why: "The list is what a restarted orchestrator needs to continue. The customer learns the outcome now; what is owed is the platform's problem, not theirs.",
          },
          {
            text: 'It sends the void with request id `saga-81:void-auth`. The call times out. The orchestrator keeps the void recorded as owed and retries it with the same request id, with exponential backoff, recording each attempt.',
            why: 'A timeout is an unknown outcome: Payments may have voided before failing. The same request id makes a second void harmless.',
            learnerCompletes: true,
          },
          {
            text: 'Meanwhile it releases the cabin and the deck space, each with its own request id, and records both as done.',
            why: 'Compensations that do not depend on each other need not wait for one that is stuck. Releasing capacity quickly matters to other customers.',
          },
          {
            text: "After 20 minutes Payments recovers and a retry succeeds. The orchestrator records the saga as FAILED-COMPENSATED. Had the void still been failing after an hour, it would have raised a task for an operator with the saga's history; the authorization's own expiry is the last backstop.",
            why: 'The saga ends only when everything it owes has been done or handed to a person.',
          },
          {
            text: "If the authorization had timed out instead, the orchestrator would first resolve the outcome: query Payments by the request id, or retry the authorization with the same id. A known decline leads to compensation; a known authorization continues the saga. If the outcome is still unknown at the step's deadline, it sends a void with the same id, which is safe whether or not the authorization exists, then compensates the holds.",
            why: 'Compensating on a timeout without first resolving it or voiding by key can leave a customer with an authorization hold and no booking.',
          },
        ],
        result:
          'The saga ends in a recorded final state with nothing owed. The customer was told once, capacity was released within minutes, and an operator would have been involved only if the void could not succeed.',
        incorrectApproach: {
          approach:
            "Run the steps in one request handler and, in a `catch` block, call each service's undo endpoint once in reverse order.",
          whyItFails:
            "If the handler's process dies, nothing remembers which steps completed, so the holds are never released and the authorization is never voided. A single undo attempt that times out is simply lost, and the releases queued behind it never run. There is also no way for an operator to see which bookings are half done.",
        },
      },
      {
        id: 'recall-failed-compensation',
        type: 'recall',
        title: 'Check: a compensation that cannot complete',
        item: {
          kind: 'question',
          id: 'distsys-txmsg-009',
        },
      },
      {
        id: 'apply-redesign',
        type: 'application',
        title: 'Application: redesigning a booking flow that charges without booking',
        item: {
          kind: 'question',
          id: 'distsys-txmsg-004',
        },
      },
      {
        id: 'transfer-onboarding',
        type: 'transfer',
        title: 'Transfer: onboarding a tenant across four systems',
        item: {
          kind: 'question',
          id: 'distsys-txmsg-010',
        },
        shift:
          'The participants are now an identity provider, a billing provider and configuration, some of whose effects (an accepted invitation) cannot be withdrawn, so the order of steps carries as much weight as the compensations.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A saga is local transactions plus compensations: atomic in the eventual sense, never isolated.',
          'A compensation is a new business action that can fail; retry it idempotently until it succeeds, and hand it to a person after a deadline.',
          'Persist the saga state before each step and send commands through an outbox, so a crash resumes instead of forgetting.',
          'A timeout is an unknown outcome: resolve it, or void by the same key, before compensating.',
          'Put hard-to-undo effects after the pivot; after the pivot, only forward recovery.',
          'Orchestration makes the flow visible and changeable in one place; choreography removes the central component and scatters the flow.',
        ],
      },
    ],
    completion: {
      attempt: ['recall-failed-compensation', 'apply-redesign', 'transfer-onboarding'],
    },
    resources: [
      {
        kind: 'design',
        id: 'design-order-management',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'bfbd92a934edc134',
      limitations:
        'Part 7A. An independent model checked every step of the worked example, the incorrect approach, the summary and the fit of the practice items against microservices.io (fetched) and Richardson ch. 4 and Temporal docs (knowledge), then re-checked the rewritten example. No human review.',
    },
  },
])
