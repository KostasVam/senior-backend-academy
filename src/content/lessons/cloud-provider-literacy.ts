import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'cloud-provider-literacy',
    title: 'Cloud provider literacy: AWS, Google Cloud and an Azure orientation',
    objectives: [
      { concept: 'cloud-networking', objective: 'cloud-net-providers' },
      { concept: 'cloud-identity-access', objective: 'iam-provider-model' },
    ],
    level: 3,
    prerequisites: ['cloud-networking', 'cloud-identity-access', 'managed-service-semantics'],
    minutes: 50,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['cloud-networking', 'cloud-identity-access', 'managed-service-semantics'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [{ kind: 'question', id: 'infra-delivery-022' }],
      },
      {
        id: 'reading',
        type: 'explanation',
        title: 'How to read a provider you do not know yet',
        depths: {
          foundational: [
            'Most backend engineers work on one provider and are asked, sooner or later, to design or review something on another. The services correspond closely; their **scopes**, **defaults** and **failure behaviour** do not, and those are what break a ported design. This lesson is documentation literacy: every figure in it is quoted from the providers’ documentation as read on 2026-12-14, nothing was run against a cloud account, and the figures will change. Check the current page before you rely on one.',
            '',
            'For any service, read the documentation for five things:',
            '',
            '1. **Scope.** Is the resource zonal, regional or global? What happens to it when one zone fails?',
            '2. **Defaults.** What is allowed or denied when you have configured nothing? Which protective settings are off by default?',
            '3. **Failure semantics.** What does a failover do, how long does it take, and what do clients see (a new address, dropped connections, a duplicate message)?',
            '4. **Limits.** Quotas, throttling responses and maximum sizes, and whether they are per account, per project or per region.',
            '5. **Identity.** Which principal does the workload use, and how does it get credentials without a stored key?',
            '',
            'The managed services lesson applied the same reading to one database; here it is applied across providers. The depth is on AWS and Google Cloud; Azure is an orientation: enough to recognise the components and their scopes, not to operate them.',
          ].join('\n'),
        },
        simplifications: [
          'Pricing is not compared: prices differ by region and change often, and none were verified for this lesson.',
          'Only the services a typical backend touches are covered; analytics, machine learning and edge services are left out.',
        ],
      },
      {
        id: 'service-map',
        type: 'diagram',
        title: 'A backend’s building blocks on three providers',
        purpose:
          'Compare within each row, not only across names. The same need is met at different scopes (zonal, regional) and with different failure behaviour; those cells are what a migration must translate.',
        exhibit: {
          id: 'services',
          kind: 'table',
          title: 'Service map with documented behaviour',
          columns: ['Need', 'AWS', 'Google Cloud', 'Azure (orientation)'],
          rows: [
            ['Managed Kubernetes', 'EKS: control plane runs at least two API server instances and three etcd instances across three Availability Zones; nodes as managed node groups, self-managed nodes, Fargate or Auto Mode', 'GKE: a zonal cluster has one control plane in one zone, a regional cluster replicates it across zones; Autopilot manages the nodes for you', 'AKS: Azure manages the control plane; nodes are VMs in node pools, billed as VMs; Free, Standard and Premium tiers'],
            ['Relational database with a standby', 'RDS Multi-AZ: synchronous standby in another zone, not readable; failover changes the DNS record, typically 60 to 120 seconds', 'Cloud SQL high availability: primary and standby in two zones, writes made durable in both zones; the instance keeps its IP address; about 60 seconds of unavailability during failover', 'Azure Database for PostgreSQL or SQL Database; high availability not read for this lesson'],
            ['Work queue', 'SQS: standard queues deliver at least once with best-effort order; FIFO queues exist; visibility timeout 30 seconds by default, up to 12 hours', 'Pub/Sub with one subscription: at-least-once by default; pull or push; exactly-once delivery only for pull subscriptions', 'Service Bus queue: one consumer per message; peek-lock gives at-least-once, receive-and-delete at-most-once'],
            ['Fan-out to several consumers', 'SNS topic with SQS queues (or Lambda, HTTP) subscribed', 'Pub/Sub topic: each subscription receives its own copy', 'Service Bus topic: each subscription receives its own copy'],
            ['Object storage', 'S3: a bucket’s Region is chosen at creation; name and Region cannot be changed later', 'Cloud Storage: bucket location is a region, a dual-region or a multi-region', 'Blob Storage: storage account → container → blob'],
            ['Metrics, logs, alerts', 'CloudWatch metrics, alarms and Logs', 'Cloud Monitoring (alerting policies, dashboards) and Cloud Logging', 'Azure Monitor: metrics, logs in Log Analytics queried with KQL'],
          ],
          caption: 'Quoted and summarised from the providers’ documentation read on 2026-12-14. Behaviour and figures change; read the current pages before relying on them.',
        },
        alt: 'A table of six needs across AWS, Google Cloud and Azure. Managed Kubernetes: EKS runs its control plane across three zones; GKE has zonal clusters with one control plane and regional clusters with replicated control planes, and Autopilot manages nodes; AKS has an Azure-managed control plane and VM node pools. Relational database with a standby: RDS Multi-AZ fails over by DNS change in typically 60 to 120 seconds, with an unreadable standby; Cloud SQL high availability keeps the same IP and is unavailable for about 60 seconds; Azure’s equivalent was not read. Work queue: SQS is at-least-once with a 30-second default visibility timeout; Pub/Sub is at-least-once with exactly-once only for pull; Service Bus peek-lock is at-least-once. Fan-out: SNS to SQS, Pub/Sub topics, Service Bus topics. Object storage: S3 buckets fixed to a Region, Cloud Storage locations, Azure storage accounts with containers and blobs. Monitoring: CloudWatch, Cloud Monitoring and Logging, Azure Monitor with Log Analytics.',
      },
      {
        id: 'networks',
        type: 'explanation',
        title: 'Networks and identities: where the scopes differ',
        depths: {
          foundational: [
            '**Networks.** An AWS VPC belongs to one Region, and each subnet lies in one Availability Zone. A Google Cloud VPC network is a **global** resource, together with its routes and firewall rules, and its subnets are **regional**: one subnet can hold VMs in every zone of its region, and VMs in two regions of one network reach each other on internal addresses if the firewall allows it. Google Cloud offers auto mode networks, which create a subnet in every region from `10.128.0.0/9`, and custom mode networks, which it recommends for production because you choose the ranges. An Azure virtual network belongs to one region, and Microsoft states that virtual networks and subnets span all availability zones in the region; virtual networks connect to each other by peering.',
            '',
            '**Filtering.** All three have a stateful filter close to the instance. AWS security groups only allow. Google Cloud firewall rules are defined on the network, enforced for each VM, target VMs by network tag or by service account, can allow or deny, and use priorities from 0 to 65535 (default 1000); every network has an implied rule that denies ingress and one that allows egress. Azure network security groups have allow and deny rules with priorities from 100 to 4096, and default rules (for example `DenyAllInbound` at 65500) that your rules override. Only AWS adds a stateless subnet-level layer, the network ACL.',
            '',
            '**Outbound NAT.** An AWS NAT gateway is zonal in its classic form (a regional mode now exists). Google Cloud’s Cloud NAT is configured on a Cloud Router in a region and serves subnets in that region only; Google describes it as a distributed, software-defined service rather than a proxy VM or appliance. Azure NAT Gateway is attached to subnets.',
          ].join('\n'),
          mechanism: [
            '**Granting permissions.** AWS attaches JSON policies to identities and to resources. Google Cloud attaches an **allow policy** to a resource; the policy contains **role bindings** that give a role (a named set of permissions) to principals, and policies are inherited down the hierarchy from organisation to folder to project to resource. Google advises against basic roles (Owner, Editor, Viewer) in production in favour of predefined or custom roles, and also supports deny policies. Azure RBAC grants by **role assignment**: a security principal (user, group, service principal or managed identity), a role definition and a **scope** (management group, subscription, resource group or resource); assignments are additive, and deny assignments are checked first.',
            '',
            '**Workload identity.** Each platform gives code on its VMs an identity without a stored key: an IAM role through an instance profile on AWS, a service account attached to the VM on Google Cloud, a managed identity on Azure. Azure distinguishes system-assigned managed identities, which live and die with one resource, from user-assigned ones, which are separate resources that several workloads can share. For workloads outside the provider, Google Cloud’s Workload Identity Federation exchanges an external token through its Security Token Service for a short-lived one, configured with workload identity pools and providers, attribute mappings and attribute conditions; Google warns that service account keys can present a security risk if they are not managed correctly, and recommends a separate pool per environment. AWS does the same with `AssumeRoleWithWebIdentity` and a role trust policy, as the previous lesson showed for GitHub Actions.',
          ].join('\n'),
        },
        simplifications: [
          'Azure identity is reduced to RBAC and managed identities; Microsoft Entra ID’s wider features are not covered.',
          'Shared VPC on Google Cloud and transit designs on AWS and Azure are left out.',
        ],
      },
      {
        id: 'worked-translate',
        type: 'worked-example',
        title: 'Worked example: porting a three-zone AWS layout to Google Cloud',
        problem:
          'The order service from the previous lesson runs in one AWS Region with nine subnets (public, application and database in each of three zones), a NAT gateway per zone, security groups chained by reference and an instance role per tier. Translate the design to one Google Cloud region.',
        assumptions: [
          'The address plan `10.40.0.0/16` stays the same.',
          'The database moves to Cloud SQL with high availability; the load balancer is a regional external Application Load Balancer.',
        ],
        steps: [
          {
            text: 'Create one custom-mode VPC network with one regional subnet for the application tier, `apps` `10.40.16.0/20`, with VMs spread across three zones of that region, plus the proxy-only subnet in that region that a regional external Application Load Balancer requires. The database tier gets no subnet of its own: Cloud SQL is reached over a private connection (Private Service Connect or private services access).',
            why: 'Google Cloud subnets are regional, so the per-zone subnets of the AWS design collapse; zone spreading becomes a property of the instance group, not of the subnet. The public tier disappears because the load balancer is a managed service whose proxies use the proxy-only subnet.',
          },
          {
            text: 'Translate the security group chain into firewall rules that target service accounts: allow TCP 8080 to VMs running as `orders-app` from the proxy-only subnet’s range (the source address of requests from the load balancer’s proxies) and from the health check probe range `35.191.0.0/16`, and keep the implied deny for all other ingress.',
            why: 'Targeting by service account follows the workload the way security group references do on AWS, without relying on address ranges inside the subnet. Google Cloud documents both sources: packets from the proxies come from the proxy-only subnet, and health check probes for this load balancer type come from `35.191.0.0/16`; without an allow rule the implied deny blocks the probes and every backend is marked unhealthy.',
          },
          {
            text: 'Replace the three NAT gateways.',
            why: 'Cloud NAT is regional: one Cloud Router with one Cloud NAT gateway in the region serves the `apps` subnet in every zone. There is nothing to place per zone. If the service later adds a second region, that region needs its own Cloud Router and Cloud NAT, and partners that allow-list source addresses must receive the new addresses.',
            learnerCompletes: true,
          },
          {
            text: 'Replace instance roles with a service account per tier, attached to the VMs, granted predefined roles on the specific resources they use, not basic roles on the project.',
            why: 'The least-privilege rule is the same; only the grant mechanism changes, from a policy on a role to a role binding on a resource.',
          },
          {
            text: 'Re-read the failure semantics that change: Cloud SQL keeps the instance IP across a failover (RDS changes the DNS record), with about 60 seconds of unavailability documented.',
            why: 'Client settings tuned for one provider’s failover, such as DNS cache lifetimes, are not automatically right for the other; connection retry and timeouts still matter.',
          },
        ],
        result:
          'One network, two regional subnets (the application subnet and the load balancer’s proxy-only subnet) instead of nine zonal ones, a private connection to Cloud SQL, firewall rules by service account, one regional Cloud NAT, a service account per tier with narrow roles, and a note of which failure behaviours differ from AWS.',
        incorrectApproach: {
          approach: 'Copy the AWS layout literally: nine subnets named by zone, one Cloud NAT per "zone subnet", and network tags named after the security groups.',
          whyItFails:
            'It multiplies resources without adding isolation, because a Google Cloud subnet does not bind VMs to a zone; Cloud NAT cannot be placed per zone; and it hides the scopes that do matter (regional NAT, global firewall rules) behind familiar names.',
        },
      },
      {
        id: 'apply-scopes',
        type: 'application',
        title: 'Application: where the network scopes differ',
        item: { kind: 'question', id: 'infra-delivery-023' },
      },
      {
        id: 'transfer-nat',
        type: 'transfer',
        title: 'Transfer: a second region that cannot get out',
        item: { kind: 'question', id: 'infra-delivery-024' },
        shift:
          'Instead of translating a design, you diagnose a failure on the target provider, where a global network makes a regional component easy to forget.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Read every service for scope, defaults, failure semantics, limits and identity; names match across providers, these do not.',
          'AWS: regional VPC, zonal subnets. Google Cloud: global VPC network with global routes and firewall rules, regional subnets. Azure: regional virtual network whose subnets span the zones.',
          'Security groups, Google Cloud firewall rules and Azure network security groups are stateful; only AWS network ACLs are stateless.',
          'NAT: zonal (or regional) NAT gateways on AWS, regional Cloud NAT on a Cloud Router, NAT Gateway attached to subnets on Azure.',
          'Grants: policies on identities and resources (AWS), role bindings in inherited allow policies (Google Cloud), role assignments at a scope (Azure).',
          'Keyless workload identity exists everywhere: instance roles, attached service accounts, managed identities, and federation for workloads outside the provider.',
          'Every figure here is from documentation read on 2026-12-14; check the current page before relying on it.',
        ],
      },
    ],
    completion: { attempt: ['apply-scopes', 'transfer-nat'] },
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'ceb53f2dbc4b8633',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
