import { code, defineIncident } from '@/content/define'

export default defineIncident({
  id: 'incident-retry-storm-cascade',
  title: 'Shop-wide outage that outlives a 38-second database switchover',
  module: 'distributed-systems',
  subtopic: 'resilience',
  difficulty: 'expert',
  tags: ['retries', 'retry-storm', 'metastable-failure', 'timeouts', 'load-shedding', 'cascading-failure'],

  alert:
    '**PagerDuty, 14:06 UTC:** `edge-gateway` 5xx rate is 64% on `/cart`, `/checkout` and `/search` and has been above 50% for 3 minutes. `storefront-bff`, `cart-service`, `offer-service` and `inventory-service` all report error-rate and latency alerts. Customers cannot add items to the cart or check out.',

  context: {
    summary:
      'The company in this exercise is a fictional online shop. A cart request passes through four services: `storefront-bff` asks `cart-service` for the cart, `cart-service` asks `offer-service` to price each line, and `offer-service` asks `inventory-service` whether the items are in stock. `inventory-service` is shared: `search-service` and fulfilment call it too. All services are Spring Boot 3 on Java 21 with virtual threads enabled, so none of them has a fixed pool of request threads. `inventory-service` runs 10 pods and handles about 100 requests per second per pod at full CPU; normal load is 650 requests per second (400 from `offer-service`, 250 from the other callers). Its PostgreSQL database has a primary and a standby.',
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Web and mobile clients', pos: [0, 140] },
        { id: 'gw', kind: 'api-gateway', label: 'edge-gateway', pos: [200, 140] },
        { id: 'bff', kind: 'service', label: 'storefront-bff (8 pods)', instances: 8, pos: [420, 140] },
        { id: 'cart', kind: 'service', label: 'cart-service (12 pods)', instances: 12, pos: [640, 140] },
        { id: 'offer', kind: 'service', label: 'offer-service (12 pods)', instances: 12, pos: [860, 140] },
        { id: 'inventory', kind: 'service', label: 'inventory-service (10 pods)', instances: 10, pos: [1080, 140] },
        { id: 'search', kind: 'service', label: 'search-service (6 pods)', instances: 6, pos: [860, 20] },
        {
          id: 'pg',
          kind: 'sql-db',
          label: 'inventory-db (PostgreSQL, primary and standby)',
          instances: 2,
          pos: [1300, 140],
        },
        { id: 'mon', kind: 'monitoring', label: 'Prometheus, tracing', pos: [640, 290] },
      ],
      edges: [
        { id: 'e1', from: 'client', to: 'gw', kind: 'sync' },
        { id: 'e2', from: 'gw', to: 'bff', kind: 'sync', label: 'timeout 30 s' },
        { id: 'e3', from: 'bff', to: 'cart', kind: 'sync' },
        { id: 'e4', from: 'cart', to: 'offer', kind: 'sync' },
        { id: 'e5', from: 'offer', to: 'inventory', kind: 'sync' },
        { id: 'e6', from: 'search', to: 'inventory', kind: 'sync' },
        { id: 'e7', from: 'gw', to: 'search', kind: 'sync' },
        { id: 'e8', from: 'inventory', to: 'pg', kind: 'sync' },
        { id: 'e9', from: 'mon', to: 'inventory', kind: 'observes' },
      ],
    },
  },

  timeline: [
    { at: '11:20', text: 'inventory-service 3.9.1 deployed (rolling). No alerts.' },
    {
      at: '14:02:11',
      text: 'Planned switchover of inventory-db to its upgraded standby begins. Announced impact: "under one minute".',
    },
    {
      at: '14:02:49',
      text: 'New primary accepts connections. The DBA verifies replication and closes the maintenance at 14:03.',
    },
    { at: '14:06', text: 'Gateway 5xx alert fires. Errors have not subsided since the switchover.' },
    {
      at: '14:11',
      text: 'Kubernetes has restarted six inventory-service pods after failed liveness probes. Error rates unchanged.',
    },
    {
      at: '14:20',
      text: 'Incident commander asks for a diagnosis. The outage has lasted 18 minutes; the switchover lasted 38 seconds.',
    },
  ],

  evidence: [
    {
      category: 'logs',
      caption: 'storefront-bff application log, one request thread, 14:19:37 to 14:20:07.',
      exhibit: {
        id: 'bff-log',
        kind: 'logs',
        source: 'application',
        title: 'storefront-bff log',
        entries: [
          {
            at: '14:19:47.206',
            service: 'storefront-bff',
            level: 'WARN',
            message:
              'GET http://cart-service/carts/c-5f02e1 attempt 1 of 3 failed: java.net.http.HttpTimeoutException: request timed out',
            traceId: 'c07d…41a',
            attrs: { thread: 'tomcat-handler-48211', logger: 'c.h.bff.cart.CartClient' },
          },
          {
            at: '14:19:57.306',
            service: 'storefront-bff',
            level: 'WARN',
            message:
              'GET http://cart-service/carts/c-5f02e1 attempt 2 of 3 failed: java.net.http.HttpTimeoutException: request timed out',
            traceId: 'c07d…41a',
            attrs: { thread: 'tomcat-handler-48211', logger: 'c.h.bff.cart.CartClient' },
          },
          {
            at: '14:20:07.406',
            service: 'storefront-bff',
            level: 'WARN',
            message:
              'GET http://cart-service/carts/c-5f02e1 attempt 3 of 3 failed: java.net.http.HttpTimeoutException: request timed out',
            traceId: 'c07d…41a',
            attrs: { thread: 'tomcat-handler-48211', logger: 'c.h.bff.cart.CartClient' },
          },
          {
            at: '14:20:07.415',
            service: 'storefront-bff',
            level: 'ERROR',
            message: 'GET /cart failed after 30214 ms',
            traceId: 'c07d…41a',
            attrs: { thread: 'tomcat-handler-48211', logger: 'c.h.bff.api.CartController' },
            detail:
              'org.springframework.web.client.ResourceAccessException: I/O error on GET request for "http://cart-service/carts/c-5f02e1": request timed out\nCaused by: java.net.http.HttpTimeoutException: request timed out',
          },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'Service overview at 14:20, with normal values for comparison.',
      exhibit: {
        id: 'status-overview',
        kind: 'table',
        title: 'Service status at 14:20',
        columns: [
          'Service',
          'Pods ready',
          'Errors seen by its callers',
          'p99 latency',
          'CPU (% of limit)',
          'Normal p99',
        ],
        rows: [
          ['edge-gateway', '6 of 6', '64% (mostly 504)', '30.0 s', '21%', '310 ms'],
          ['storefront-bff', '8 of 8', '78%', '30.2 s', '38%', '240 ms'],
          ['cart-service', '12 of 12', '89%', '15.2 s', '55%', '160 ms'],
          ['offer-service', '12 of 12', '94%', '6.1 s', '71%', '90 ms'],
          ['search-service', '6 of 6', '41%', '2.1 s', '44%', '120 ms'],
          ['inventory-service', '4 of 10', '98% (timeouts at the callers)', '2.0 s (caller timeout)', '100%', '35 ms'],
          ['inventory-db', 'primary and standby', '0%', '4.2 ms', '14%', '4 ms'],
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'HTTP requests per second sent from each layer to the next (client-side `http_client_requests` counters), 13:50 to 14:25.',
      exhibit: {
        id: 'request-rates',
        kind: 'series',
        title: 'Request rate between layers on the cart path',
        xLabel: 'minutes after 13:50',
        unit: 'requests/s',
        series: [
          {
            name: 'gateway to storefront-bff (user requests)',
            points: [
              [0, 400],
              [10, 402],
              [12, 398],
              [13, 410],
              [15, 455],
              [18, 500],
              [20, 515],
              [25, 520],
              [30, 520],
              [35, 518],
            ],
          },
          {
            name: 'storefront-bff to cart-service',
            points: [
              [0, 400],
              [12, 400],
              [12.5, 900],
              [13, 1180],
              [14, 1290],
              [16, 1380],
              [20, 1430],
              [25, 1440],
              [30, 1440],
              [35, 1435],
            ],
          },
          {
            name: 'cart-service to offer-service',
            points: [
              [0, 400],
              [12, 400],
              [12.5, 1900],
              [13, 3300],
              [14, 3650],
              [16, 3900],
              [20, 4110],
              [25, 4150],
              [30, 4150],
              [35, 4140],
            ],
          },
          {
            name: 'offer-service to inventory-service',
            points: [
              [0, 400],
              [12, 400],
              [12.5, 1200],
              [13, 10400],
              [14, 10900],
              [16, 11500],
              [20, 12100],
              [25, 12200],
              [30, 12200],
              [35, 12180],
            ],
          },
        ],
        measure: 'rate',
        description:
          'Each line is the per-second rate of outgoing HTTP attempts from one layer to the next, summed over all pods of the calling service, from the client-side `http_client_requests` counters scraped every 15 seconds.',
        markers: [
          { x: 12.2, label: 'switchover starts', kind: 'event' },
          { x: 12.8, label: 'switchover complete', kind: 'event' },
          { x: 16, label: 'alert', kind: 'alert' },
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'Resilience4j retry counters (`resilience4j_retry_calls_total` by `kind`, as rates) and HTTP attempts for the three clients on the cart path.',
      exhibit: {
        id: 'retry-metrics',
        kind: 'table',
        title: 'Retry outcomes per client, calls per second',
        columns: ['Client (service, retry instance)', 'Metric', '13:55', '14:20'],
        rows: [
          ['storefront-bff, cart', 'successful_without_retry', 400, 40],
          ['storefront-bff, cart', 'successful_with_retry', 'below 1', 72],
          ['storefront-bff, cart', 'failed_with_retry', 0, 408],
          ['storefront-bff, cart', 'HTTP attempts sent', 400, '1,440'],
          ['cart-service, offer', 'successful_without_retry', 400, 57],
          ['cart-service, offer', 'successful_with_retry', 'below 1', 107],
          ['cart-service, offer', 'failed_with_retry', 0, '1,276'],
          ['cart-service, offer', 'HTTP attempts sent', 400, '4,150'],
          ['offer-service, inventory', 'successful_without_retry', 400, 83],
          ['offer-service, inventory', 'successful_with_retry', 'below 1', 161],
          ['offer-service, inventory', 'failed_with_retry', 0, '3,906'],
          ['offer-service, inventory', 'HTTP attempts sent', 400, '12,200'],
        ],
        caption:
          'A "call" is one logical operation of the client, including all its attempts. `failed_without_retry` is 0 for all three clients.',
      },
    },
    {
      category: 'resources',
      caption: 'inventory-service and its database, 13:50 to 14:25.',
      exhibit: {
        id: 'inventory-saturation',
        kind: 'series',
        title: 'inventory-service saturation and inventory-db load',
        xLabel: 'minutes after 13:50',
        unit: '%',
        series: [
          {
            name: 'inventory-service CPU, ready pods (% of limit)',
            points: [
              [0, 65],
              [10, 66],
              [12, 66],
              [12.4, 12],
              [12.8, 60],
              [13, 100],
              [15, 100],
              [20, 100],
              [25, 100],
              [30, 100],
              [35, 100],
            ],
          },
          {
            name: 'Requests answered within the caller timeout of 2 s',
            points: [
              [0, 100],
              [12, 100],
              [12.3, 0],
              [12.8, 0],
              [13, 6],
              [15, 4],
              [18, 3],
              [20, 2],
              [25, 2],
              [30, 2],
              [35, 2],
            ],
          },
          {
            name: 'inventory-db primary CPU',
            points: [
              [0, 22],
              [12, 22],
              [12.3, 1],
              [12.8, 6],
              [13, 28],
              [15, 21],
              [18, 16],
              [20, 14],
              [25, 14],
              [30, 13],
              [35, 14],
            ],
          },
          {
            name: 'inventory-service pods ready (% of 10)',
            points: [
              [0, 100],
              [12, 100],
              [14, 100],
              [15, 90],
              [17, 70],
              [19, 50],
              [21, 40],
              [25, 50],
              [28, 30],
              [30, 40],
              [35, 40],
            ],
          },
        ],
        measure: 'percentage',
        description:
          'CPU lines are utilisation as a percentage of the container CPU limit, averaged over ready pods (inventory-service) or taken from the primary (database). The answered line is the share of calls from `offer-service` that received a response within its 2 s client timeout. The pods line is ready pods as a percentage of the 10 configured.',
        markers: [
          { x: 12.2, label: 'switchover starts', kind: 'event' },
          { x: 12.8, label: 'switchover complete', kind: 'event' },
        ],
      },
    },
    {
      category: 'config',
      caption:
        'Timeout and retry settings on the cart path, from the gateway route and the three application.yml files.',
      exhibit: {
        id: 'client-config',
        kind: 'code',
        language: 'yaml',
        title: 'Client configuration, layer by layer',
        code: code`
          # edge-gateway: route /cart/** -> storefront-bff
          response-timeout: 30s
          retries: 0
          ---
          # storefront-bff: application.yml (client for cart-service)
          spring.threads.virtual.enabled: true
          clients:
            cart:
              connect-timeout: 1s
              read-timeout: 10s
          resilience4j:
            retry:
              instances:
                cart:
                  max-attempts: 3
                  wait-duration: 100ms
                  retry-exceptions:
                    - org.springframework.web.client.ResourceAccessException
                    - org.springframework.web.client.HttpServerErrorException
          ---
          # cart-service: application.yml (client for offer-service)
          spring.threads.virtual.enabled: true
          clients:
            offer:
              connect-timeout: 1s
              read-timeout: 5s
          resilience4j:
            retry:
              instances:
                offer:
                  max-attempts: 3
                  wait-duration: 100ms
                  retry-exceptions:
                    - org.springframework.web.client.ResourceAccessException
                    - org.springframework.web.client.HttpServerErrorException
          ---
          # offer-service: application.yml (client for inventory-service)
          spring.threads.virtual.enabled: true
          clients:
            inventory:
              connect-timeout: 1s
              read-timeout: 2s
          resilience4j:
            retry:
              instances:
                inventory:
                  max-attempts: 3
                  wait-duration: 50ms
                  retry-exceptions:
                    - org.springframework.web.client.ResourceAccessException
                    - org.springframework.web.client.HttpServerErrorException
          # None of the three files has a circuitbreaker, bulkhead, ratelimiter or timelimiter section.
        `,
      },
    },
    {
      category: 'traces',
      caption:
        'Trace of one `GET /cart` request at 14:19:37. Only the subtree of the first cart-service call is expanded; the second and third have the same shape.',
      exhibit: {
        id: 'trace-cart',
        kind: 'trace',
        title: 'Trace c07d…41a, GET /cart, 504 after 30.0 s (25 of 55 spans shown)',
        traceId: 'c07d…41a',
        spans: [
          {
            id: 'gw',
            service: 'edge-gateway',
            op: 'GET /cart',
            startMs: 0,
            durMs: 30000,
            error: true,
            status: 'HTTP 504',
          },
          {
            id: 'bff',
            parent: 'gw',
            service: 'storefront-bff',
            op: 'GET /cart',
            startMs: 3,
            durMs: 30214,
            error: true,
            status: 'ResourceAccessException',
          },
          {
            id: 'a1',
            parent: 'bff',
            service: 'storefront-bff',
            op: 'GET cart-service /carts/{id} (attempt 1)',
            startMs: 5,
            durMs: 10000,
            error: true,
            status: 'timeout',
            attempt: 1,
          },
          {
            id: 'c1',
            parent: 'a1',
            service: 'cart-service',
            op: 'GET /carts/{id}',
            startMs: 9,
            durMs: 15212,
            error: true,
            status: 'HTTP 503',
          },
          {
            id: 'b1',
            parent: 'c1',
            service: 'cart-service',
            op: 'POST offer-service /offers/price (attempt 1)',
            startMs: 12,
            durMs: 5000,
            error: true,
            status: 'timeout',
            attempt: 1,
          },
          {
            id: 'o1',
            parent: 'b1',
            service: 'offer-service',
            op: 'POST /offers/price',
            startMs: 15,
            durMs: 6104,
            error: true,
            status: 'HTTP 503',
          },
          {
            id: 'i1',
            parent: 'o1',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 1)',
            startMs: 17,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 1,
          },
          {
            id: 's1',
            parent: 'i1',
            service: 'inventory-service',
            op: 'POST /stock/batch',
            startMs: 6412,
            durMs: 21,
            status: 'HTTP 200',
          },
          {
            id: 'i2',
            parent: 'o1',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 2)',
            startMs: 2067,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 2,
          },
          {
            id: 'i3',
            parent: 'o1',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 3)',
            startMs: 4117,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 3,
          },
          {
            id: 'b2',
            parent: 'c1',
            service: 'cart-service',
            op: 'POST offer-service /offers/price (attempt 2)',
            startMs: 5112,
            durMs: 5000,
            error: true,
            status: 'timeout',
            attempt: 2,
          },
          {
            id: 'o2',
            parent: 'b2',
            service: 'offer-service',
            op: 'POST /offers/price',
            startMs: 5115,
            durMs: 6104,
            error: true,
            status: 'HTTP 503',
          },
          {
            id: 'i4',
            parent: 'o2',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 1)',
            startMs: 5117,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 1,
          },
          {
            id: 'i5',
            parent: 'o2',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 2)',
            startMs: 7167,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 2,
          },
          {
            id: 'i6',
            parent: 'o2',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 3)',
            startMs: 9217,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 3,
          },
          {
            id: 'b3',
            parent: 'c1',
            service: 'cart-service',
            op: 'POST offer-service /offers/price (attempt 3)',
            startMs: 10212,
            durMs: 5000,
            error: true,
            status: 'timeout',
            attempt: 3,
          },
          {
            id: 'o3',
            parent: 'b3',
            service: 'offer-service',
            op: 'POST /offers/price',
            startMs: 10215,
            durMs: 6104,
            error: true,
            status: 'HTTP 503',
          },
          {
            id: 'i7',
            parent: 'o3',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 1)',
            startMs: 10217,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 1,
          },
          {
            id: 'i8',
            parent: 'o3',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 2)',
            startMs: 12267,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 2,
          },
          {
            id: 'i9',
            parent: 'o3',
            service: 'offer-service',
            op: 'POST inventory-service /stock/batch (attempt 3)',
            startMs: 14317,
            durMs: 2000,
            error: true,
            status: 'timeout',
            attempt: 3,
          },
          {
            id: 'a2',
            parent: 'bff',
            service: 'storefront-bff',
            op: 'GET cart-service /carts/{id} (attempt 2)',
            startMs: 10105,
            durMs: 10000,
            error: true,
            status: 'timeout',
            attempt: 2,
          },
          {
            id: 'c2',
            parent: 'a2',
            service: 'cart-service',
            op: 'GET /carts/{id} (13 child spans not shown)',
            startMs: 10109,
            durMs: 15212,
            error: true,
            status: 'HTTP 503',
          },
          {
            id: 'a3',
            parent: 'bff',
            service: 'storefront-bff',
            op: 'GET cart-service /carts/{id} (attempt 3)',
            startMs: 20205,
            durMs: 10000,
            error: true,
            status: 'timeout',
            attempt: 3,
          },
          {
            id: 'c3',
            parent: 'a3',
            service: 'cart-service',
            op: 'GET /carts/{id} (13 child spans not shown)',
            startMs: 20209,
            durMs: 15212,
            error: true,
            status: 'HTTP 503',
          },
          {
            id: 's9',
            parent: 'i9',
            service: 'inventory-service',
            op: 'POST /stock/batch',
            startMs: 21730,
            durMs: 24,
            status: 'HTTP 200',
          },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'inventory-service pods at 14:20 and the events of one of them.',
      exhibit: {
        id: 'inventory-pods',
        kind: 'code',
        language: 'plaintext',
        title: 'kubectl get pods / describe pod, namespace shop',
        code: code`
          $ kubectl get pods -n shop -l app=inventory-service
          NAME                                 READY   STATUS    RESTARTS        AGE
          inventory-service-6c8f7d9b5d-2hx9q   0/1     Running   3 (41s ago)     179m
          inventory-service-6c8f7d9b5d-4kzvw   1/1     Running   2 (3m12s ago)   179m
          inventory-service-6c8f7d9b5d-7pd8n   0/1     Running   3 (2m5s ago)    178m
          inventory-service-6c8f7d9b5d-b6m2c   1/1     Running   1 (9m41s ago)   178m
          inventory-service-6c8f7d9b5d-cq5tj   0/1     Running   2 (58s ago)     178m
          inventory-service-6c8f7d9b5d-f9wzl   0/1     Running   3 (104s ago)    178m
          inventory-service-6c8f7d9b5d-jn4rv   1/1     Running   2 (4m27s ago)   177m
          inventory-service-6c8f7d9b5d-k2s7h   0/1     Running   2 (16s ago)     177m
          inventory-service-6c8f7d9b5d-r8xgd   1/1     Running   0               176m
          inventory-service-6c8f7d9b5d-t3vbq   0/1     Running   3 (2m51s ago)   176m

          $ kubectl describe pod inventory-service-6c8f7d9b5d-2hx9q -n shop | tail -6
          Events:
            Type     Reason     Age                 From     Message
            ----     ------     ----                ----     -------
            Warning  Unhealthy  71s (x9 over 15m)   kubelet  Liveness probe failed: Get "http://10.44.9.14:8080/actuator/health/liveness": context deadline exceeded (Client.Timeout exceeded while awaiting headers)
            Normal   Killing    71s (x3 over 14m)   kubelet  Container app failed liveness probe, will be restarted
            Warning  Unhealthy  6s (x58 over 17m)   kubelet  Readiness probe failed: Get "http://10.44.9.14:8080/actuator/health/readiness": context deadline exceeded (Client.Timeout exceeded while awaiting headers)
        `,
      },
    },
    {
      category: 'db-metrics',
      caption: 'inventory-db at 14:20.',
      exhibit: {
        id: 'db-status',
        kind: 'table',
        title: 'inventory-db: state after the switchover',
        columns: ['Metric', 'Value at 14:20', 'Normal range'],
        rows: [
          ['Current primary', 'inventory-db-2 (promoted 14:02:49)', 'inventory-db-1 until today'],
          ['Unavailable', '14:02:11 to 14:02:49 (38 s)', 'n/a'],
          ['CPU utilisation', '14%', '20 to 25%'],
          ['Transactions per second', '1,230', '1,900 to 2,100'],
          ['Connections from inventory-service', '164 of 300', '200 (10 pods x 20)'],
          ['  state = active', 6, '5 to 10'],
          ['Query p99 (pg_stat_statements)', '4.2 ms', '3 to 5 ms'],
          ['Lock waits', 0, '0'],
          ['Replication lag of the new standby', '0 s', '0 s'],
          ['Buffer cache hit ratio', '99.1%', '99.6%'],
        ],
      },
    },
    {
      category: 'deploys',
      caption: 'Deployments and maintenance in the last four weeks that touch the cart path.',
      exhibit: {
        id: 'deploy-history',
        kind: 'deploys',
        title: 'Change history',
        entries: [
          {
            at: '23 days ago',
            service: 'platform-http-starter',
            version: '4.0.0',
            summary:
              'Service-to-service HTTP clients retry failed calls by default (3 attempts); adopted since by storefront-bff, cart-service and offer-service',
          },
          { at: 'Yesterday 16:10', service: 'storefront-bff', version: '8.3.0', summary: 'New cart summary widget' },
          {
            at: 'Today 11:20',
            service: 'inventory-service',
            version: '3.9.1',
            summary: 'Batch stock lookup returns a per-warehouse breakdown',
          },
          {
            at: 'Today 14:02',
            service: 'inventory-db',
            version: 'PostgreSQL 16 minor update',
            summary:
              'Planned switchover to the upgraded standby; unavailable 14:02:11 to 14:02:49; maintenance closed at 14:03',
          },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'HTTP requests per second between the layers, 14:25 to 14:55, in the same form as the earlier graph.',
      exhibit: {
        id: 'rates-after-shedding',
        kind: 'series',
        title: 'Request rate between layers, 14:25 to 14:55',
        xLabel: 'minutes after 13:50',
        unit: 'requests/s',
        measure: 'rate',
        description:
          'Per-second rate of outgoing HTTP attempts from each layer to the next, from the client-side `http_client_requests` counters, summed over all pods. The first line is the rate the gateway forwards to `storefront-bff`.',
        series: [
          {
            name: 'gateway to storefront-bff (user requests)',
            points: [
              [35, 518],
              [36, 520],
              [36.5, 26],
              [46, 26],
              [47, 52],
              [50, 130],
              [53, 260],
              [56, 400],
              [59, 520],
              [65, 520],
            ],
          },
          {
            name: 'storefront-bff to cart-service',
            points: [
              [35, 1435],
              [36, 1440],
              [37, 260],
              [38, 60],
              [46, 28],
              [47, 55],
              [50, 135],
              [53, 265],
              [56, 405],
              [59, 521],
              [65, 521],
            ],
          },
          {
            name: 'cart-service to offer-service',
            points: [
              [35, 4140],
              [36, 4150],
              [37, 500],
              [38, 70],
              [46, 28],
              [47, 55],
              [50, 135],
              [53, 265],
              [56, 405],
              [59, 521],
              [65, 521],
            ],
          },
          {
            name: 'offer-service to inventory-service',
            points: [
              [35, 12180],
              [36, 12200],
              [37, 2800],
              [38, 450],
              [39, 60],
              [46, 28],
              [47, 55],
              [50, 136],
              [53, 266],
              [56, 406],
              [59, 522],
              [65, 522],
            ],
          },
        ],
        markers: [
          { x: 36, label: 'gateway rejection enabled', kind: 'config' },
          { x: 46, label: 'all pods ready, admission raised in steps', kind: 'event' },
          { x: 59, label: 'all traffic admitted', kind: 'event' },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'inventory-service over the same period.',
      exhibit: {
        id: 'inventory-health-after-shedding',
        kind: 'series',
        title: 'inventory-service CPU, readiness and answered share, 14:25 to 14:55',
        xLabel: 'minutes after 13:50',
        unit: '%',
        measure: 'percentage',
        description:
          'CPU is utilisation as a percentage of the container limit, averaged over ready pods. Answered is the share of calls from `offer-service` that received a response within its 2 s client timeout. Pods ready is a percentage of the 10 configured.',
        series: [
          {
            name: 'inventory-service CPU, ready pods (% of limit)',
            points: [
              [35, 100],
              [37, 100],
              [38, 100],
              [39, 69],
              [40, 58],
              [43, 35],
              [46, 28],
              [47, 31],
              [50, 39],
              [53, 52],
              [56, 66],
              [59, 77],
              [65, 77],
            ],
          },
          {
            name: 'Requests answered within the caller timeout of 2 s',
            points: [
              [35, 2],
              [37, 12],
              [38, 55],
              [39, 99],
              [40, 100],
              [65, 100],
            ],
          },
          {
            name: 'inventory-service pods ready (% of 10)',
            points: [
              [35, 40],
              [38, 40],
              [40, 50],
              [42, 70],
              [44, 90],
              [46, 100],
              [65, 100],
            ],
          },
        ],
        markers: [
          { x: 36, label: 'gateway rejection enabled', kind: 'config' },
          { x: 46, label: 'all pods ready, admission raised in steps', kind: 'event' },
        ],
      },
    },
    {
      category: 'resources',
      caption:
        'The Resilience4j retry counters of the three clients at 14:20 and at 14:55, with the configured attempt limit.',
      exhibit: {
        id: 'retry-counters-after-ramp',
        kind: 'table',
        title: 'Retry outcomes per client, calls per second, before and after',
        columns: ['Client (service, retry instance)', 'Metric', '14:20', '14:55'],
        rows: [
          ['storefront-bff, cart', 'successful_without_retry', 40, 519],
          ['storefront-bff, cart', 'failed_with_retry', 408, 0],
          ['storefront-bff, cart', 'HTTP attempts sent', '1,440', 521],
          ['storefront-bff, cart', 'max-attempts (configured)', 3, 3],
          ['cart-service, offer', 'successful_without_retry', 57, 519],
          ['cart-service, offer', 'failed_with_retry', '1,276', 0],
          ['cart-service, offer', 'HTTP attempts sent', '4,150', 521],
          ['cart-service, offer', 'max-attempts (configured)', 3, 3],
          ['offer-service, inventory', 'successful_without_retry', 83, 519],
          ['offer-service, inventory', 'failed_with_retry', '3,906', 0],
          ['offer-service, inventory', 'HTTP attempts sent', '12,200', 522],
          ['offer-service, inventory', 'max-attempts (configured)', 3, 3],
        ],
        caption:
          'A "call" is one logical operation of the client, including all its attempts. `successful_with_retry` is below 1 for all three clients at 14:55.',
      },
    },
    {
      category: 'resources',
      caption:
        'HTTP requests per second between the layers, 14:25 to 14:55, while the three clients are changed one after another.',
      exhibit: {
        id: 'rates-after-retry-change',
        kind: 'series',
        title: 'Request rate between layers during the client rollouts',
        xLabel: 'minutes after 13:50',
        unit: 'requests/s',
        measure: 'rate',
        description:
          'Per-second rate of outgoing HTTP attempts from each layer to the next, from the client-side `http_client_requests` counters, summed over all pods. The first line is the rate the gateway forwards to `storefront-bff`.',
        series: [
          {
            name: 'gateway to storefront-bff (user requests)',
            points: [
              [35, 518],
              [50, 520],
              [65, 520],
            ],
          },
          {
            name: 'storefront-bff to cart-service',
            points: [
              [35, 1435],
              [53, 1440],
              [54, 700],
              [56, 540],
              [60, 520],
              [65, 520],
            ],
          },
          {
            name: 'cart-service to offer-service',
            points: [
              [35, 4140],
              [47, 4150],
              [48, 1450],
              [53, 1440],
              [54, 700],
              [56, 540],
              [60, 520],
              [65, 520],
            ],
          },
          {
            name: 'offer-service to inventory-service',
            points: [
              [35, 12180],
              [41, 12180],
              [42, 4200],
              [47, 4180],
              [48, 1500],
              [53, 1450],
              [54, 720],
              [56, 545],
              [60, 520],
              [65, 520],
            ],
          },
        ],
        markers: [
          { x: 41, label: 'offer-service rollout complete', kind: 'config' },
          { x: 47, label: 'cart-service rollout complete', kind: 'config' },
          { x: 53, label: 'storefront-bff rollout complete', kind: 'config' },
        ],
      },
    },
    {
      category: 'resources',
      caption: 'inventory-service over the same period.',
      exhibit: {
        id: 'inventory-health-after-retry-change',
        kind: 'series',
        title: 'inventory-service CPU, readiness and answered share during the rollouts',
        xLabel: 'minutes after 13:50',
        unit: '%',
        measure: 'percentage',
        description:
          'CPU is utilisation as a percentage of the container limit, averaged over ready pods. Answered is the share of calls from `offer-service` that received a response within its 2 s client timeout. Pods ready is a percentage of the 10 configured.',
        series: [
          {
            name: 'inventory-service CPU, ready pods (% of limit)',
            points: [
              [35, 100],
              [55, 100],
              [56, 100],
              [58, 100],
              [60, 77],
              [65, 77],
            ],
          },
          {
            name: 'Requests answered within the caller timeout of 2 s',
            points: [
              [35, 2],
              [53, 3],
              [54, 25],
              [56, 60],
              [58, 90],
              [60, 100],
              [65, 100],
            ],
          },
          {
            name: 'inventory-service pods ready (% of 10)',
            points: [
              [35, 40],
              [53, 40],
              [56, 50],
              [58, 70],
              [60, 100],
              [65, 100],
            ],
          },
        ],
        markers: [{ x: 53, label: 'storefront-bff rollout complete', kind: 'config' }],
      },
    },
    {
      category: 'resources',
      caption: 'inventory-service requests in progress, 14:25 to 14:40.',
      exhibit: {
        id: 'inventory-in-flight-after-timeout-change',
        kind: 'series',
        title: 'inventory-service requests in progress',
        xLabel: 'minutes after 13:50',
        unit: 'requests',
        measure: 'gauge',
        description:
          'Server-side count of requests accepted and not yet completed, summed over all inventory-service pods and sampled every 15 seconds.',
        series: [
          {
            name: 'requests in progress, all pods',
            points: [
              [35, 24000],
              [36, 24500],
              [37, 41000],
              [38, 56000],
              [40, 62000],
              [45, 64000],
              [50, 64000],
            ],
          },
        ],
        markers: [{ x: 36, label: 'offer-service timeout changed to 10 s', kind: 'config' }],
      },
    },
    {
      category: 'db-metrics',
      caption: 'inventory-service and inventory-db around the switchback, 14:25 to 14:40.',
      exhibit: {
        id: 'db-after-switchback',
        kind: 'series',
        title: 'inventory-db primary CPU and answered share around the switchback',
        xLabel: 'minutes after 13:50',
        unit: '%',
        measure: 'percentage',
        description:
          'Database CPU is utilisation of the current primary. Answered is the share of calls from `offer-service` that received a response within its 2 s client timeout.',
        series: [
          {
            name: 'inventory-db primary CPU',
            points: [
              [35, 14],
              [36.2, 14],
              [36.3, 1],
              [36.8, 1],
              [37, 10],
              [38, 14],
              [45, 14],
            ],
          },
          {
            name: 'Requests answered within the caller timeout of 2 s',
            points: [
              [35, 2],
              [36.2, 2],
              [36.3, 0],
              [36.8, 0],
              [37, 2],
              [45, 2],
            ],
          },
        ],
        markers: [
          { x: 36.2, label: 'switchback starts', kind: 'event' },
          { x: 36.8, label: 'switchback complete', kind: 'event' },
        ],
      },
    },
  ],

  initialEvidence: ['bff-log', 'status-overview'],
  budgetMinutes: 28,

  steps: [
    {
      id: 'request-rates',
      kind: 'metrics',
      label: 'Compare request rates between the layers, from the gateway down to inventory-service',
      costMinutes: 4,
      reveals: ['request-rates'],
      value: 'key',
      rationale:
        'The decisive graph. User traffic rose from 400 to 520 requests per second, yet inventory-service is being sent 12,200. Each hop multiplies the rate by a little less than three, the multiplication began at the switchover, and it did not stop when the switchover did. The load is generated inside the platform.',
    },
    {
      id: 'retry-metrics',
      kind: 'metrics',
      label: 'Look at the retry counters of the HTTP clients in each layer',
      costMinutes: 3,
      reveals: ['retry-metrics'],
      value: 'key',
      rationale:
        'Identifies the multiplier. In every layer nearly all calls end as `failed_with_retry`, and attempts are 2.8 to 2.9 times the calls. Three layers of three attempts: up to 27 requests to inventory-service for one user request.',
    },
    {
      id: 'client-config',
      kind: 'config',
      label: 'Read the timeout and retry configuration of the three calling services',
      costMinutes: 5,
      reveals: ['client-config'],
      value: 'key',
      rationale:
        'Explains why the storm sustains itself: three attempts everywhere with a fixed wait of 50 to 100 ms, no backoff, no jitter, no budget, no circuit breaker. Each callee can spend longer on its three attempts (6.1 s, 15.2 s) than its caller waits for one (5 s, 10 s), so callers give up and retry while the previous work is still running.',
    },
    {
      id: 'inventory-saturation',
      kind: 'metrics',
      label: 'Look at inventory-service saturation and its database over the last 35 minutes',
      costMinutes: 3,
      reveals: ['inventory-saturation'],
      value: 'supporting',
      rationale:
        'Separates the trigger from the present state: the database dipped for 38 seconds and has been underused since, while inventory-service went to 100% CPU and answers 2% of requests in time. It also shows capacity shrinking as pods fail their probes.',
    },
    {
      id: 'trace',
      kind: 'traces',
      label: 'Open a distributed trace of a failed GET /cart request',
      costMinutes: 4,
      reveals: ['trace-cart'],
      value: 'supporting',
      rationale:
        'Makes the fan-out visible for one request: 3 calls to cart-service, 9 to offer-service, 27 to inventory-service. It also shows inventory-service starting work on a request 4.4 seconds after its caller had timed out, and cart-service still working after the gateway has returned 504.',
    },
    {
      id: 'pods',
      kind: 'other',
      label: 'List the inventory-service pods and read their events',
      costMinutes: 3,
      reveals: ['inventory-pods'],
      value: 'supporting',
      rationale:
        'Shows the second feedback loop: overloaded pods fail liveness and readiness probes, are restarted or taken out of rotation, and the remaining pods receive even more of the same load. Restarts are part of the problem here, not a remedy.',
    },
    {
      id: 'deploys',
      kind: 'deploys',
      label: 'Review recent deployments and maintenance',
      costMinutes: 2,
      reveals: ['deploy-history'],
      value: 'supporting',
      rationale:
        'Confirms the trigger and its end time, and shows where the retries came from: a shared client library that turned them on by default in every layer three weeks ago.',
    },
    {
      id: 'db-check',
      kind: 'metrics',
      label: 'Check the inventory database after the switchover',
      costMinutes: 5,
      reveals: ['db-status'],
      value: 'low',
      rationale:
        'The switchover started the incident, so the database is the first suspect. It is healthy and doing less work than on a normal day, which the overview table already suggested. Worth knowing, but it does not explain why nothing recovered.',
    },
    {
      id: 'scale-inventory',
      kind: 'other',
      label: 'Scale inventory-service from 10 to 20 pods and watch',
      costMinutes: 8,
      reveals: [],
      value: 'misleading',
      rationale:
        'The saturated service looks like the one that needs capacity. Twenty pods handle about 2,000 requests per second against 12,900 offered, and 20 pools of 20 connections exceed the 300 connections the database allows. New pods fail their probes as soon as they receive traffic. Eight minutes later nothing has changed.',
    },
    {
      id: 'restart-chain',
      kind: 'other',
      label: 'Restart offer-service, then cart-service, then storefront-bff, one at a time',
      costMinutes: 10,
      reveals: [],
      value: 'misleading',
      rationale:
        'Restarting one layer drops its in-flight calls for a moment. The layer above treats that as failures and retries, the layer below is still overloaded, and the restarted pods come back into the same storm. The loop has to be broken at its input, not at one of its stages.',
    },
  ],

  hypotheses: [
    {
      id: 'retry-amplification',
      statement:
        'Three layers each retry three times without backoff, budget or deadline, so failures at inventory-service are amplified up to 27 times; the retry load alone exceeds its capacity, which keeps it failing and keeps the retries coming.',
      verdict: 'root',
      why: 'User traffic is 520 requests per second; inventory-service is sent 12,200 from this path, more than twelve times what its 10 pods can handle. Retry counters show about 2.9 attempts per call in each layer. Since 98% of attempts time out, the amplification stays near its maximum, and the service spends its capacity on requests whose callers have already given up. The state sustains itself although the trigger ended at 14:02:49.',
    },
    {
      id: 'db-switchover',
      statement: 'The switchover of inventory-db made inventory-service unavailable.',
      verdict: 'contributing',
      why: 'True for 38 seconds, and it is the trigger: it produced the first wave of timeouts. It is not the cause of an 18-minute outage. The database has been healthy since 14:02:49 and is now at 14% CPU. A system without the amplification would have recovered within seconds of the switchover completing.',
    },
    {
      id: 'db-degraded',
      statement:
        'The new database primary is still degraded (cold cache, replication, locks), so inventory-service remains slow.',
      verdict: 'wrong',
      why: 'Query p99 is 4.2 ms, there are no lock waits, replication lag is zero and CPU is below its normal range. The database executes fewer transactions than usual because inventory-service completes less work, not because it cannot keep up.',
    },
    {
      id: 'traffic-surge',
      statement: 'A surge of external traffic (campaign, bot, attack) is overloading the platform.',
      verdict: 'wrong',
      why: 'The gateway forwards 520 requests per second, 30% above normal, and that increase began after the errors did: users reloading the page. The rate multiplies between internal layers, by 2.77, 2.88 and 2.94, which no external client can cause.',
    },
    {
      id: 'inventory-regression',
      statement:
        'inventory-service 3.9.1, deployed this morning, has a performance regression or is under-provisioned.',
      verdict: 'wrong',
      why: 'It served 650 requests per second at about 65% CPU for more than two and a half hours after the deployment. It is now being sent about 12,900 requests per second, twenty times its normal load. Any version at any reasonable size fails under that.',
    },
    {
      id: 'network',
      statement: 'A network or service-mesh fault is dropping calls to inventory-service.',
      verdict: 'wrong',
      why: 'The requests arrive: the trace contains server spans in inventory-service for them, starting seconds after the caller timed out, and the ready pods are at 100% CPU. Calls time out because the server is too busy to answer in 2 seconds, not because packets are lost.',
    },
  ],

  mitigations: [
    {
      id: 'shed-load',
      text: 'Shed load at the gateway: reject all but about 5% of cart and search traffic with a fast 503, wait until all inventory-service pods are ready, then ramp up in steps',
      effect: 'resolves',
      why: 'Breaks the loop at its input. With offered load below capacity, pods pass their probes and answer in time; successful calls are not retried, so the amplification collapses to about one. Ramping in steps keeps the system on the healthy side. Users see a clean error page for a few minutes instead of a 30-second hang.',
      consequence:
        'The gateway starts answering about 95% of cart and search requests with an immediate 503. Over the next two minutes the request rate to inventory-service falls from over 12,000 to a few hundred per second, the pods that were failing probes become ready again and answers arrive within the caller timeout. Once all ten pods are ready, admitted traffic is raised in steps back to the full 520 requests per second. The retry configuration of the three clients is unchanged.',
      evidence: ['rates-after-shedding', 'inventory-health-after-shedding', 'retry-counters-after-ramp'],
    },
    {
      id: 'disable-retries',
      text: 'Set max-attempts to 1 for the three clients (storefront-bff, cart-service, offer-service) and roll the change out',
      effect: 'resolves',
      why: 'Removes the multiplier. Without retries inventory-service is sent about 520 requests per second from this path plus the other callers, below its capacity. It must be done in all three layers: disabling retries only in offer-service still leaves 9 attempts per user request, around 4,150 requests per second. Slower than shedding, because it needs three rollouts.',
      consequence:
        'Three rollouts follow, offer-service first, then cart-service, then storefront-bff. After the first two the rate to inventory-service is still well above what its ready pods can serve and the error rates barely move. When the third rollout completes, the rates between the layers fall to roughly the user request rate and the pods return to ready.',
      evidence: ['rates-after-retry-change', 'inventory-health-after-retry-change'],
    },
    {
      id: 'scale-inventory',
      text: 'Scale inventory-service from 10 to 20 pods',
      effect: 'neutral',
      why: 'Doubles a capacity that is short by a factor of twelve. The additional connection pools (400 in total) also exceed the 300 connections of the database, so some new pods cannot start cleanly.',
      consequence:
        'Ten more inventory-service pods start and receive traffic. They fail their readiness and liveness probes shortly afterwards, the connection count on inventory-db approaches its limit of 300, and after about eight minutes the request rates and error rates are as they were before.',
    },
    {
      id: 'rolling-restart',
      text: 'Restart the services one at a time, starting with inventory-service',
      effect: 'neutral',
      why: 'Kubernetes has been restarting inventory-service pods for fifteen minutes with no effect. A fresh pod receives its share of 12,200 requests per second the moment it is ready. Nothing about the load changes.',
      consequence:
        'Each pod restarts and becomes ready in turn, then receives its share of the request rate. Error rates and latency in all layers stay at the levels seen before the restarts.',
    },
    {
      id: 'raise-timeouts',
      text: 'Raise the offer-service to inventory-service timeout from 2 s to 10 s so that calls can complete',
      effect: 'harmful',
      why: 'Requests then wait longer in an overloaded service while cart-service still gives up after 5 seconds and retries. More requests are in flight at once, more of the completed work is discarded, and recovery moves further away.',
      consequence:
        'The new timeout is rolled out to offer-service. Calls to inventory-service now wait up to 10 seconds instead of 2, while cart-service still abandons its calls to offer-service after 5 seconds. The number of requests in progress in inventory-service rises, and the share answered in time does not improve.',
      evidence: ['inventory-in-flight-after-timeout-change'],
    },
    {
      id: 'fail-back',
      text: 'Switch the database back to the old primary',
      effect: 'harmful',
      why: 'The database is healthy. Another switchover is another 38 seconds of total unavailability, a fresh wave of timeouts on top of the storm, and a move onto the server that was just taken out for maintenance.',
      consequence:
        'The database is unavailable for about 38 seconds while the old primary is promoted. inventory-service cannot reach it during that time and the request rate between the layers does not fall. When the switchback completes, the database is healthy again and the layers above are in the state they were in before.',
      evidence: ['db-after-switchback'],
    },
  ],

  fixes: [
    {
      id: 'retry-budget-one-layer',
      text: 'Retry in one layer only, with a retry budget (for example at most 10% additional calls per client) and exponential backoff with jitter',
      quality: 'root',
      why: 'Removes the multiplication. A budget caps the extra load at a fraction of normal traffic whatever the failure rate; retrying in a single layer, the one that knows whether the operation is safe to repeat, removes the exponent; backoff with jitter spreads what is left over time. Worst-case amplification drops from 27 to about 1.1.',
    },
    {
      id: 'deadline-propagation',
      text: 'Propagate deadlines: send the remaining time budget with each call, and stop working on a request when its deadline has passed',
      quality: 'defense',
      why: "Stops the waste. Today offer-service starts a third attempt for a caller that timed out a second earlier, and inventory-service processes requests nobody is waiting for. With a propagated deadline a service refuses or abandons such work, and its timeouts and attempts always fit inside the caller's.",
    },
    {
      id: 'circuit-breakers',
      text: 'Add circuit breakers to the three clients',
      quality: 'defense',
      why: 'When most calls to a dependency fail, an open breaker fails fast and sends only probe traffic. That gives the dependency the breathing room it needs and gives users a quick answer. It limits the damage once failure is widespread, but does not address the multiplication at lower failure rates.',
    },
    {
      id: 'server-load-shedding',
      text: 'Protect inventory-service with admission control: bounded concurrency, a short queue, and cheap early rejection when full',
      quality: 'defense',
      why: 'A service should keep its goodput when overloaded. With virtual threads there is no accidental limit any more, so it has to be explicit: accept what can be served within the deadline, reject the rest immediately with a 503. Health probes should be answered outside that queue so that overload does not turn into restarts.',
    },
    {
      id: 'autoscale',
      text: 'Give inventory-service twice the pods and CPU-based autoscaling',
      quality: 'cosmetic',
      why: 'More headroom makes small incidents less likely to tip over. It does not survive a multiplier of 27, autoscaling reacts in minutes while a retry storm forms in seconds, and the database connection limit caps how far it can scale.',
    },
    {
      id: 'more-retries',
      text: 'Raise max-attempts to 5 in each layer so that calls ride out a 40-second switchover',
      quality: 'harmful',
      why: 'Three layers of five attempts is a multiplier of 125. Five immediate attempts span a few seconds, not 40, so they would not have bridged the switchover anyway. Planned maintenance is handled by draining or by one patient retry with backoff at the edge.',
    },
  ],

  notesRubric: [
    {
      id: 'amplification',
      text: 'Quantifies the amplification: three layers of three attempts, up to 27 calls per user request, and cites the measured rates per layer',
      weight: 3,
      level: 'must',
    },
    {
      id: 'trigger-vs-cause',
      text: 'Separates the trigger (38-second switchover, long over) from the cause (retry amplification that sustains the overload)',
      weight: 3,
      level: 'must',
    },
    {
      id: 'metastable',
      text: 'Explains why the system does not recover on its own: failures cause retries, retries cause overload, overload causes failures',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'wasted-work',
      text: 'Explains the timeout mismatch: a callee with retries can take longer than its caller waits, so work continues for callers that have given up',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'break-loop',
      text: 'Chooses a mitigation that breaks the feedback loop (shed load or disable retries in all layers) and explains why scaling, restarting and longer timeouts do not',
      weight: 2,
      level: 'senior',
    },
    {
      id: 'design',
      text: 'Proposes structural fixes: retry budget, retries in one layer, backoff with jitter, deadline propagation, circuit breakers, server-side load shedding',
      weight: 2,
      level: 'staff',
    },
  ],

  debrief: {
    narrative:
      'At 14:02:11 the inventory database was switched over to its standby. For 38 seconds every call to `inventory-service` hung and timed out. That was planned, announced and uneventful on the database side.\n\nThree weeks earlier a shared client library had turned on retries by default: three attempts, a fixed wait of 50 to 100 ms. `storefront-bff`, `cart-service` and `offer-service` each adopted it. Nobody multiplied the numbers. When calls to `inventory-service` began to fail, `offer-service` sent each one three times; `cart-service`, seeing `offer-service` fail, called it three times; `storefront-bff` did the same to `cart-service`. One user request became up to 27 requests at the bottom. Within a minute `inventory-service` was being sent more than 10,000 requests per second from a path that normally sends 400.\n\nWhen the database came back at 14:02:49, the service faced over twelve times its capacity. It could not answer within 2 seconds, so the callers timed out and retried, so the load stayed. The timeouts made it worse: `offer-service` needs up to 6.1 seconds for its three attempts, but `cart-service` waits only 5; `cart-service` needs 15.2 seconds, `storefront-bff` waits 10. Each layer abandons a call and starts a new one while the old one is still fanning out below. `inventory-service` ended up processing requests whose callers had left seconds earlier, at 100% CPU, with 2% of answers arriving in time. Overloaded pods failed their health probes, were restarted or removed from rotation, and left more load for the rest. Users reloading the page added another 30%.\n\nThis is a metastable failure: a system pushed by a brief trigger into a state that feeds itself. Removing the trigger does not help, because the trigger is no longer what keeps it there. Only reducing the load below capacity does, by shedding traffic at the edge or switching the retries off.',
    idealPath: ['deploys', 'request-rates', 'retry-metrics', 'client-config', 'inventory-saturation'],
    prevention:
      "- Decide where retries live. One layer retries, preferably the one closest to the user that knows the operation is idempotent; the others fail fast.\n- Give every client a retry budget, so that retries can add at most a small fraction to normal load, and use exponential backoff with jitter.\n- Propagate deadlines end to end and drop work whose deadline has passed. Derive each timeout from the caller's remaining budget, including the callee's retries.\n- Put circuit breakers on calls to shared dependencies, and admission control in front of every service: bounded concurrency, short queues, cheap rejection.\n- Keep health probes independent of request load, so that overload does not become a restart loop.\n- Treat shared client defaults as architecture decisions. A library that enables retries everywhere changes the worst-case load of every shared service.\n- Rehearse: inject a 30-second outage of a shared dependency in a test environment and check that load on it stays near normal and that the system recovers by itself.",
    interviewAngle:
      'This incident tests whether you think in feedback loops. Weak answers chase the trigger (the database) or the victim (scale inventory-service). Strong answers notice that the bottom of the stack receives more than twenty times the user traffic, compute 3 x 3 x 3, and state the defining property of a metastable failure: the cause that started it is gone, and the system stays down anyway. They mitigate by cutting load at the edge, accept a short, clean partial outage to end a long, messy one, and then discuss design: retry budgets, a single retrying layer, deadline propagation, and services that protect their own goodput. Staff-level candidates also ask how a platform default reached three layers without anyone computing the product.',
  },

  references: [
    {
      title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
      url: 'https://sre.google/sre-book/addressing-cascading-failures/',
      kind: 'book',
    },
    {
      title: 'Site Reliability Engineering, chapter 21: Handling Overload',
      url: 'https://sre.google/sre-book/handling-overload/',
      kind: 'book',
    },
    {
      title: "Amazon Builders' Library: Timeouts, retries, and backoff with jitter",
      url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
      kind: 'article',
    },
    {
      title: 'Bronson, Aghayev, Charapko, Zhu: Metastable Failures in Distributed Systems',
      kind: 'paper',
      locator: 'HotOS 2021',
    },
    { title: 'Resilience4j documentation: Retry', url: 'https://resilience4j.readme.io/docs/retry', kind: 'official' },
  ],
  lab: {
    startingHypotheses: [
      'The database switchover left the new primary slow or misconfigured.',
      "inventory-service is under-provisioned, or this morning's release made it slower.",
      'Something inside the platform is sending far more requests than the users are.',
      'A network or service-mesh fault is dropping calls between the services.',
      'A campaign, bot or attack is sending extra traffic from outside.',
    ],
    misleading: [
      {
        exhibit: 'db-status',
        explanation:
          'The switchover is the only change at the moment the errors began, and the database shows fewer transactions per second than normal and a slightly lower cache hit ratio. Both look like a database that is not fully healthy. A freshly promoted primary has a slightly colder cache, and it is doing less work because inventory-service completes less, while query latency, lock waits and replication lag are all normal.',
      },
      {
        exhibit: 'status-overview',
        explanation:
          'inventory-service is the only service at 100% CPU with the lowest ready-pod count, which suggests it is simply too small. The table shows where the load is being absorbed, not where it comes from: the same service handled its normal traffic comfortably at a third of its CPU for hours, and the request-rate graph shows what changed.',
      },
    ],
    recovery: {
      signals:
        'Watch the rate from `offer-service` to `inventory-service` fall to roughly the user request rate, the share of calls answered within 2 s return to about 100%, and all ten pods stay ready without further restarts. Then check that the ratio of HTTP attempts to calls in each layer is close to 1 and that `failed_with_retry` is near zero. Keep watching while traffic is admitted in steps: a rise in the attempt rate that outpaces the user rate means the loop is forming again.',
      rootCause:
        'Shedding load or switching retries off stops the storm but removes only the immediate amplification. The three clients still retry three times at a fixed short interval with no budget, circuit breaker or propagated deadline, so another dependency slowdown can start the same loop. Disabling retries in all three layers removes the multiplier until a better policy is in place. Shedding at the gateway leaves the configuration as it was. In both cases the retry policy, timeout hierarchy and server-side admission control still have to change.',
    },
    rubric: {
      evidence: [
        {
          id: 'compare-rates-across-layers',
          text: 'Compares the request rate at each layer with the user request rate and identifies where the multiplication happens',
          weight: 3,
          level: 'must',
        },
        {
          id: 'use-retry-counters',
          text: 'Uses the retry counters (calls against attempts, failed_with_retry) to establish the per-layer multiplier rather than inferring it',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'check-timeout-nesting',
          text: "Reads timeouts and attempt limits together to see that a callee can outlast its caller's wait",
          weight: 2,
          level: 'senior',
        },
        {
          id: 'discount-healthy-database',
          text: 'Rules the database out as the present cause from its own metrics (query latency, lock waits, replication lag, CPU) and does not keep pursuing it',
          weight: 1,
          level: 'must',
        },
      ],
      reasoning: [
        {
          id: 'trigger-versus-sustaining-cause',
          text: 'Separates the 38-second switchover (trigger) from the amplification that keeps the system overloaded after it ended',
          weight: 3,
          level: 'must',
        },
        {
          id: 'compute-worst-case-amplification',
          text: 'Works out the multiplication from three layers of three attempts and checks it against the measured rates',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'explain-self-sustaining-loop',
          text: 'Explains why probes, restarts and wasted work on abandoned requests make the overload worse, not better',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'reject-capacity-explanations',
          text: 'Explains why scaling inventory-service or raising timeouts cannot meet a load that is a multiple of its capacity',
          weight: 2,
          level: 'senior',
        },
      ],
      recovery: [
        {
          id: 'cut-offered-load',
          text: 'Picks an action that reduces the offered load below capacity (edge shedding, or retries off in every layer) and says why',
          weight: 3,
          level: 'must',
        },
        {
          id: 'verify-with-rates-and-answers',
          text: 'Verifies recovery with the attempt rate, the share answered in time and pod readiness, not with absence of alerts alone',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'ramp-in-steps',
          text: 'Defines what must hold before declaring recovery: with shedding, restores traffic in steps while watching for the loop re-forming; with retries off, waits until all three layers are changed; either way notes the remaining exposure',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'plan-structural-follow-up',
          text: 'Names the follow-up: a retry budget in one layer, backoff with jitter, deadline propagation, admission control',
          weight: 2,
          level: 'staff',
        },
      ],
    },
    postmortem: {
      contributing:
        '- A shared HTTP client library enabled three attempts by default and three services adopted it without anyone multiplying the attempt limits across the call chain.\n- Retries used a fixed wait of 50 to 100 ms, with no backoff, jitter or retry budget, and the services had no circuit breakers.\n- Timeouts were not nested: a callee could spend longer on its attempts than its caller was willing to wait, and no deadline was propagated, so work continued for callers that had gone.\n- inventory-service had no admission control. With virtual threads there was no implicit limit on concurrency, and overload showed up as failed health probes and restarts.\n- A planned maintenance was announced as "under one minute" without a test of what a shared dependency outage does to the load on it.',
      detection:
        'The gateway 5xx alert fired three minutes after the errors crossed its threshold, but it said what users saw and not why. There was no alert on the ratio of request rates between layers, on retry attempts per call, or on the share of calls answered within the caller timeout, any of which would have pointed at the amplification in the first minute. The maintenance window was closed at 14:03 because the database looked healthy, which was true and misleading.',
      actions:
        "- Retry in one layer only, with a retry budget and exponential backoff with jitter; the other layers fail fast.\n- Propagate deadlines and derive each timeout from the caller's remaining time.\n- Add circuit breakers to calls to shared dependencies and bounded concurrency with early rejection to inventory-service, with health probes outside the queue.\n- Document load shedding at the gateway as a runbook step with ramp-up thresholds.\n- Add alerts on attempts per call and on cross-layer request-rate ratios, and review shared client defaults for worst-case multiplication.\n- Rehearse a 30-second outage of a shared dependency in a test environment before the next switchover.",
    },
  },
  leadership: {
    roles: [
      {
        role: 'incident-commander',
        responsibilities: [
          'Choose between shedding load at the gateway and rolling out retry changes in three services',
          'Stop further restarts and scaling of inventory-service while the loop is broken',
          'Set the update cadence and approve what customers are told',
        ],
        constraints: [
          'Does not change production directly',
          'Deliberately rejecting customer traffic needs the business owner to agree first',
        ],
      },
      {
        role: 'operations-lead',
        responsibilities: [
          'Configure gateway rejection and the stepped ramp-up, or coordinate the three retry rollouts',
          'Watch the attempt rate per layer, the share answered within 2 s and pod readiness',
        ],
        constraints: [
          'One production change at a time, so that each effect can be read',
          'Gateway rejection is one edge change; switching retries off needs three rollouts',
        ],
      },
      {
        role: 'communications-lead',
        responsibilities: [
          'Post updates for support, product, executives and the status page on the agreed cadence',
          'Keep the status page consistent with what support tells customers',
        ],
        constraints: [
          'States a cause only once the operations lead has confirmed it',
          'Gives no recovery time that depends on the ramp going well',
        ],
      },
      {
        role: 'scribe',
        responsibilities: [
          'Record every change with its time: pod restarts, rejection, each ramp step',
          'Note the closing of the maintenance at 14:03 and what it was based on',
        ],
        constraints: ['Records observations and decisions, not who is at fault'],
      },
      {
        role: 'subject-matter-expert',
        responsibilities: [
          'The platform-http-starter maintainer explains the retry defaults in each layer',
          'The DBA confirms that the new primary is healthy',
        ],
        constraints: ['Answer the operations lead; make no production change on their own'],
      },
      {
        role: 'business-owner',
        responsibilities: [
          'Decide whether a few minutes of clean errors on cart and checkout is acceptable to end a longer outage',
        ],
        constraints: ['Orders must not be accepted against stock or prices that could not be checked'],
      },
    ],
    stakeholders: [
      {
        audience: 'engineering',
        needs: 'The current hypothesis, who changes what, and which signals to watch during the ramp.',
        cadence: '15 minutes in the incident channel',
      },
      {
        audience: 'support',
        needs: 'What customers see, what will change for them next, and words they can repeat.',
        cadence: '30 minutes',
      },
      {
        audience: 'product',
        needs: 'Which journeys are broken, for how long, and whether any order needs follow-up.',
        cadence: '30 minutes',
      },
      {
        audience: 'executives',
        needs:
          'Size and trajectory of the impact, the decision taken and its trade-off, and when they will hear again.',
        cadence: '30 minutes, or at once on a major change',
      },
      {
        audience: 'customers',
        needs: 'Plain-language status on the status page and when to check back.',
        cadence: '30 minutes on the status page',
      },
    ],
    impactData: [
      {
        id: 'gateway-error-rate',
        label: 'Gateway error rate at 14:20',
        value: 64,
        unit: '%',
        exhibit: 'status-overview',
      },
      {
        id: 'cart-error-rate',
        label: 'Errors seen by callers of storefront-bff at 14:20',
        value: 78,
        unit: '%',
        exhibit: 'status-overview',
      },
      {
        id: 'user-rate-normal',
        label: 'User requests to storefront-bff before 14:02',
        value: 400,
        unit: 'requests/s',
        exhibit: 'request-rates',
      },
      {
        id: 'user-rate-incident',
        label: 'User requests to storefront-bff at 14:20',
        value: 520,
        unit: 'requests/s',
        exhibit: 'request-rates',
        note: 'includes users reloading the page',
      },
      {
        id: 'cart-failed-calls',
        label: 'storefront-bff cart calls failed after all retries at 14:20',
        value: 408,
        unit: 'calls/s',
        exhibit: 'retry-metrics',
      },
      {
        id: 'switchover',
        label: 'Database unavailable during the switchover',
        value: 38,
        unit: 's',
        exhibit: 'db-status',
      },
      {
        id: 'age-at-diagnosis',
        label: 'Outage duration when the incident commander asks for a diagnosis',
        value: 18,
        unit: 'minutes',
        note: 'timeline, 14:20',
      },
    ],
    priorities: {
      decision:
        'At 14:20 the outage has lasted 18 minutes and is not recovering by itself. The leads must choose how to end it, and in what order to restore traffic.',
      options: [
        {
          id: 'shed-at-gateway',
          text: 'Reject most cart and search traffic at the gateway, then readmit it in steps',
          tradeoff:
            'One edge change and the fastest route back. Costs several minutes of deliberate, fast errors for about 95% of cart and search requests, which needs the business owner and support briefed first.',
        },
        {
          id: 'retries-off',
          text: 'Switch retries off in storefront-bff, cart-service and offer-service',
          tradeoff:
            'Removes the multiplier without rejecting anyone on purpose, but needs three rollouts, and the error rate barely moves until the last one is done.',
        },
        {
          id: 'more-capacity',
          text: 'Add inventory-service pods and keep diagnosing',
          tradeoff:
            'Feels safe and changes nothing: the load is a multiple of capacity, and new pools would exceed the database connection limit.',
        },
      ],
      constraints: [
        'Restore a stable system before restoring throughput: admit traffic in steps',
        'Prefer fast, clean errors to 30-second hangs',
        'No further database switchover during the incident',
        'Change one thing at a time so that each effect can be attributed',
      ],
    },
    escalation: [
      {
        when: 'Before rejecting most cart and search traffic on purpose',
        to: 'The business owner for the shop, and the support lead',
        why: 'Deliberate customer-visible errors are a business trade-off, and support must be ready for the contacts they cause.',
      },
      {
        when: 'Now: checkout has been down for most customers for over 15 minutes',
        to: 'The executive on call',
        why: 'A shop-wide checkout outage of this length is a business event; executives should hear it from the incident, not from customers or social media.',
      },
      {
        when: 'If the attempt rate rises faster than user traffic during the ramp',
        to: 'The incident commander, who pauses the ramp and informs the executive on call',
        why: 'It means the loop is forming again; the recovery plan and the time in the last update no longer hold.',
      },
    ],
    referenceUpdates: [
      {
        id: 'support-1424',
        audience: 'support',
        at: '14:24',
        whatHappened:
          'Since 14:02 most cart and checkout requests, and many searches, on web and mobile fail or hang for up to 30 seconds. A planned 38-second database maintenance started it; the internal services then overloaded each other and have not recovered on their own.',
        impact:
          'About 64% of shop requests and 78% of cart requests fail. Most customers cannot add items to the cart or check out.',
        currentState: 'Stable but not recovering: error rates have been flat since about 14:10.',
        actions:
          'In the next few minutes we will reject most cart and search traffic on purpose with a fast "please try again shortly" page, so that the services can recover, then let customers back in steps.',
        nextUpdate: '14:40, or sooner if anything changes',
        unknowns:
          'When every customer can check out again. Whether any order was affected by the retries is being checked; do not promise anything about specific orders yet.',
        annotation:
          'Support needs the symptom customers see, what will change for them next and words they can repeat. It names no internal service and makes no promise of a time.',
        alternatives: [
          {
            text: '"inventory-service is at 100% CPU because of retry amplification; we are shedding at the gateway."',
            whyWorse:
              'Accurate for engineers, useless for support: no customer-visible symptom, no time, nothing to repeat.',
          },
          {
            text: '"Fixed within 10 minutes."',
            whyWorse:
              'A promise the team cannot keep, because recovery depends on the ramp. Missing it costs trust in every later update.',
          },
        ],
      },
      {
        id: 'executives-1425',
        audience: 'executives',
        at: '14:25',
        whatHappened:
          'Cart, checkout and search have been largely down since 14:02, 23 minutes so far. A planned 38-second database maintenance set it off; a retry setting shared by three internal services kept the overload going after the maintenance ended.',
        impact:
          'Between 260,000 and 420,000 cart requests failed from 14:03 to 14:20 alone, and 64% of shop traffic is failing now. Revenue impact is not estimated yet.',
        currentState: 'Not recovering by itself. The cause is identified with good confidence.',
        actions:
          "With the business owner's agreement we are rejecting most cart and search traffic for a short time so that the services recover, then readmitting customers in steps: a few minutes of clean errors to end a long period of hangs.",
        nextUpdate: '14:45',
        unknowns: 'The exact recovery time, the revenue impact, and whether any order needs repair.',
        annotation:
          'Executives need size, trajectory, the decision and its business trade-off, and when they will hear again. A range with its source is more honest than a precise-looking number.',
        alternatives: [
          {
            text: 'A full timeline of every restart, graph and hypothesis so far.',
            whyWorse:
              'Buries the decision and the trajectory, and prompts follow-up questions that interrupt the responders.',
          },
          {
            text: 'No update until the cause is certain.',
            whyWorse:
              'Silence during a shop-wide outage invites escalation through other channels and uncoordinated questions to the responders.',
          },
        ],
      },
      {
        id: 'customers-1426',
        audience: 'customers',
        at: '14:26',
        whatHappened: 'Since 14:02 UTC, adding items to the cart, checking out and searching are failing or very slow.',
        impact: 'Most customers cannot complete a purchase right now.',
        currentState: 'We have found the cause and are starting the recovery.',
        actions:
          'For a short time you may see a "please try again in a few minutes" page while we bring the shop back in stages.',
        nextUpdate: '14:45 UTC',
        unknowns: 'We cannot yet say exactly when every customer will be able to check out again.',
        annotation:
          "Plain language, the symptom from the customer's side, what they will see next and when to check back. No internal detail, no blame of the maintenance, no promised time.",
        alternatives: [
          {
            text: '"We are experiencing degraded performance."',
            whyWorse:
              'Too vague for a near-total checkout outage. Customers who cannot buy anything read it as evasive and trust later updates less.',
          },
          {
            text: '"A database upgrade caused an outage."',
            whyWorse:
              'Names the trigger as the cause, which is wrong, and invites questions the team cannot answer yet.',
          },
        ],
      },
    ],
    referenceImpact: {
      estimates: [
        {
          id: 'failed-cart-requests',
          label: 'Failed cart requests, 14:03 to 14:20',
          low: 260000,
          high: 420000,
          unit: 'requests',
          arithmetic:
            'Low, a heuristic floor rather than a measurement: the gateway error rate of 64% (service status) applied to the normal 400 user requests per second (request-rate graph): 0.64 × 400 = 256 per second, × 1,020 s (17 minutes) = 261,120. It is a floor because it uses the pre-incident rate, which ignores reloads, and the gateway rate, which includes search and is lower than the 78% on the cart path. High: storefront-bff `failed_with_retry` at 408 calls per second (retry counters at 14:20) for the same 1,020 s = 416,160. Rounded to 260,000 and 420,000. The rate rose from 400 to 520 per second as users reloaded, so the true value lies between the two.',
        },
        {
          id: 'failing-share',
          label: 'Share of requests failing at 14:20',
          low: 64,
          high: 78,
          unit: '%',
          arithmetic:
            '64% of all requests at the gateway, search included (search alone fails 41%). 78% of cart requests at storefront-bff: 408 failed of 40 + 72 + 408 = 520 calls per second in the retry counters, which matches the 78% in the service status table.',
        },
        {
          id: 'elapsed',
          label: 'Duration so far, at the 14:25 updates',
          low: 22,
          high: 23,
          unit: 'minutes',
          arithmetic:
            'Impact began at 14:02:11, when the switchover started and calls began to time out; at 14:25 that is 22 minutes 49 seconds, so "about 23 minutes" in the updates. The end time is not known at 14:25, which is why no update promises one. In hindsight, with load shedding all traffic was admitted again at 14:49 (about 47 minutes in all), and with retries switched off answers within 2 s reached 100% at 14:50 (about 48 minutes).',
        },
      ],
      assumptions: [
        'Each failed cart request is one customer action; reloads make the count overstate distinct customers',
        'Only 14:03 to 14:20 is counted for failed requests; later minutes depend on the mitigation chosen',
        'Revenue is not estimated: the exhibits contain no order values or conversion rates',
      ],
    },
    rubric: [
      {
        id: 'command-separate-from-hands',
        criterion: 'Separates command from hands-on mitigation',
        looksLike:
          'The incident commander decides and coordinates; one operations lead changes production; communications has a named owner.',
      },
      {
        id: 'impact-range-with-arithmetic',
        criterion: 'States the impact as a range with its arithmetic and assumptions',
        looksLike:
          'Uses the exhibit numbers, gives a low and a high end, and says what would move them, instead of one precise-looking figure.',
      },
      {
        id: 'decision-with-alternatives',
        criterion: 'Logs the recovery decision with the alternatives and the risk',
        looksLike:
          'For example shedding at the gateway against three retry rollouts, with the risk of the loop re-forming during the ramp and how it would be noticed.',
      },
      {
        id: 'update-fits-audience',
        criterion: "Each update answers the six questions in its audience's terms",
        looksLike:
          'Customer-side symptoms for support and customers, size and trade-off for executives, a next-update time in every update, unknowns stated, no promised recovery time.',
      },
      {
        id: 'escalate-before-rejecting',
        criterion: 'Escalates the deliberate customer-visible errors before applying them',
        looksLike: 'The business owner agrees and support is briefed before the gateway starts rejecting traffic.',
      },
      {
        id: 'owned-follow-ups',
        criterion: 'Follow-up actions are owned and verifiable',
        looksLike:
          'Each action names an owner role and how its effect will be checked, for example a retry budget verified by a rehearsed dependency outage.',
      },
      {
        id: 'blameless-language',
        criterion: 'Updates and the log are blameless',
        looksLike:
          "The maintenance and the library default are described as conditions and decisions, not as somebody's mistake.",
      },
    ],
  },
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: 'ad5551744f0586e0',
    limitations:
      'Leadership pilot (P7B.2) reviewed by an independent model: impact arithmetic recomputed against the incident exhibits, reveal only in debrief, no Staff claim; findings applied and re-reviewed. Earlier technical review kept. Leadership is self-assessed rehearsal, not evidence of professional leadership. No human review.',
  },
})
