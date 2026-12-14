import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'cloud-architecture-fundamentals',
    title: 'Cloud architecture fundamentals: zones, networks and identities',
    objectives: [
      { concept: 'cloud-networking', objective: 'cloud-net-layout' },
      { concept: 'cloud-networking', objective: 'cloud-net-diagnose' },
      { concept: 'cloud-identity-access', objective: 'iam-least-privilege' },
      { concept: 'cloud-identity-access', objective: 'iam-workload-identity' },
    ],
    level: 3,
    prerequisites: ['ip-addressing-and-routing', 'nat', 'availability-redundancy', 'oauth-and-openid-connect'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['ip-addressing-and-routing', 'nat', 'availability-redundancy', 'oauth-and-openid-connect'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check',
        items: [{ kind: 'question', id: 'infra-delivery-018' }],
      },
      {
        id: 'boundaries',
        type: 'explanation',
        title: 'Regions, zones, accounts and who is responsible for what',
        depths: {
          refresher: [
            '- A **region** is a geographic area; a **zone** (availability zone) is an isolated location inside it with its own power and networking. Spread replicas across zones to survive the loss of one.',
            '- An account (AWS), project (Google Cloud) or subscription (Azure) is a boundary for billing, quotas and access policy.',
            '- Shared responsibility: the provider secures the cloud itself; you secure what you put in it, and the split moves with the service type.',
          ].join('\n'),
          foundational: [
            'This lesson uses AWS terms for the examples and stays provider-neutral in the ideas; the next lesson, on provider literacy, translates them to Google Cloud and Azure. Nothing here was run against a cloud account: it is reading of the providers’ documentation, as read on 2026-12-14.',
            '',
            '**Regions and zones.** AWS describes an Availability Zone as one or more discrete data centers with redundant power, networking and connectivity, and says each Region has at least three of them, isolated from each other. Google Cloud describes a zone as a deployment area within a region. The practical rule is the one from the redundancy material: a service survives a zone failure only if it has capacity in more than one zone and nothing it depends on lives in one zone only. Cross-region designs are a different trade-off, covered in the multi-region lesson; failover of a database between zones is covered in the failover and promotion lesson.',
            '',
            '**Accounts and projects.** Quotas, bills and most permissions attach to an account or project. AWS documents quotas per account, some of them per Region; Google Cloud documents quotas generally per project. Separate accounts or projects for production and non-production are the simplest way to keep a test from consuming production’s quota or credentials.',
            '',
            '**Shared responsibility.** AWS phrases it as security "of" the cloud (the provider’s) and security "in" the cloud (yours). On a virtual machine (EC2) you patch the guest operating system and configure its security groups; on a more abstracted service such as S3 or DynamoDB the provider runs more, and you still own data, access policy and encryption settings. The managed services lesson showed the same split for a managed database.',
          ].join('\n'),
        },
        simplifications: [
          'Organisation-level structures (AWS Organizations, Google Cloud folders, Azure management groups) are only mentioned.',
          'Storage selection is covered in its own lesson and is not repeated here.',
        ],
      },
      {
        id: 'network',
        type: 'explanation',
        title: 'A virtual network, layer by layer',
        depths: {
          foundational: [
            '**The address space.** A VPC (virtual private cloud) is your private network inside the provider, with an address range you choose, such as `10.20.0.0/16`. It is split into **subnets**; on AWS each subnet lies entirely within one Availability Zone, so a three-zone service needs at least one subnet per zone and tier. Choose ranges that do not overlap other networks you may connect later (offices, other VPCs).',
            '',
            '**Routes decide reachability.** Each subnet has a route table. AWS calls a subnet **public** if its route table sends `0.0.0.0/0` to an internet gateway; instances there can have public addresses. A **private** subnet has no such route; its instances reach the internet, if at all, through a **NAT gateway**, which in its classic zonal form sits in a public subnet with an Elastic IP, and which only translates connections started from inside. A subnet with no route out at all is isolated, which suits databases.',
            '',
            '**Two kinds of filter.** **Security groups** attach to instances and network interfaces. They are stateful (the reply to an allowed connection is always allowed), contain only allow rules, and can refer to other security groups as sources, so "the app may reach the database" is one rule. **Network ACLs** attach to subnets, are stateless (replies need their own rule, on ephemeral ports), and are evaluated in rule-number order with allow and deny. AWS notes that neither filters DNS queries to the Route 53 Resolver or calls to the instance metadata service.',
            '',
            '**Load balancers.** A load balancer in the public subnets receives traffic and forwards it to targets in private subnets. It checks target health: an AWS Application Load Balancer routes only to healthy targets (its documented defaults for instance and IP targets are a check every 30 seconds, a 5-second timeout, 5 successes to become healthy and 2 failures to become unhealthy), and if every target is unhealthy it fails open and sends to all of them. Whether it spreads requests across zones depends on the type: cross-zone load balancing is always on for an Application Load Balancer, though it can be turned off per target group, and off by default for a Network Load Balancer.',
          ].join('\n'),
          production: [
            '**Every crossing has a price.** Traffic between zones, out to the internet and through NAT gateways is billed. AWS’s data transfer documentation says that for traffic between Availability Zones within a Region you are charged for both the inbound and the outbound side, with exceptions for some services. A chatty service that load-balances calls across all zones pays this on most calls; zone-aware routing keeps the redundancy and removes most of the traffic. Read current prices from the provider’s pricing pages; the figures in this lesson’s exercises are illustrative and are not any provider’s price.',
            '',
            '**NAT is a zonal dependency.** A classic AWS NAT gateway lives in one zone. AWS recommends one per zone with each private subnet routing to the gateway in its own zone; otherwise losing the NAT gateway’s zone takes outbound access away from healthy instances in the others. AWS has added a regional NAT gateway mode that expands across zones automatically. Either way, write down which zone each dependency lives in.',
            '',
            '**Diagnosing a private instance.** Walk one connection in both directions: the route from the subnet, the NAT gateway and its route to the internet gateway, the security group outbound rule, the network ACL in both directions, and name resolution. A timeout means something dropped packets silently; flow logs show the rejected ones. The networking failure diagnosis lesson has the general method; this is the cloud version of it.',
          ].join('\n'),
        },
        simplifications: [
          'IPv6, VPC endpoints for private access to provider services, peering and transit gateways are left out.',
          'Load balancer types are reduced to the two most common; Gateway Load Balancers and global load balancers are not covered.',
        ],
      },
      {
        id: 'flow-table',
        type: 'diagram',
        title: 'Which component allows each flow',
        purpose:
          'Read each row as a question you must answer for every flow in a design. The network ACL row is the one people forget: it must allow the reply as well as the request.',
        exhibit: {
          id: 'flows',
          kind: 'table',
          title: 'Flows of a three-tier service on AWS and what each needs',
          columns: ['Flow', 'Route', 'Security group', 'Network ACL (if not default)', 'Zonal dependency'],
          rows: [
            ['Internet → load balancer (443)', 'public subnets route to the internet gateway', 'LB group allows 443 from 0.0.0.0/0', 'inbound 443; outbound ephemeral ports', 'LB nodes in each enabled zone'],
            ['Load balancer → app (8080)', 'local route inside the VPC', 'app group allows 8080 from the LB group', 'inbound 8080 from the VPC; outbound ephemeral ports', 'targets registered in each zone'],
            ['App → database (5432)', 'local route', 'database group allows 5432 from the app group', 'inbound 5432; outbound ephemeral ports', 'primary in one zone, standby in another'],
            ['App → external API (443)', 'private subnet routes 0.0.0.0/0 to the NAT gateway', 'app group allows outbound 443', 'outbound 443; inbound ephemeral ports for the replies', 'NAT gateway per zone (or regional)'],
            ['Database → internet', 'no route', 'not applicable', 'not applicable', 'none'],
          ],
          caption: 'Constructed for this lesson from the Amazon VPC documentation read on 2026-12-14. Ephemeral ports are 1024 to 65535 for NAT gateway traffic.',
        },
        alt: 'A table of five flows in a three-tier AWS service. Internet to load balancer on 443 needs the public route to the internet gateway, a security group allowing 443, and ACL rules for 443 in and ephemeral ports out. Load balancer to app on 8080 uses the local route and a security group rule referencing the load balancer group. App to database on 5432 uses the local route and a rule referencing the app group, with the primary and standby in different zones. App to an external API goes through a NAT gateway in each zone and needs an ACL rule for inbound replies on ephemeral ports. The database has no route to the internet.',
      },
      {
        id: 'identity',
        type: 'explanation',
        title: 'Identity: who may call which API',
        depths: {
          foundational: [
            '**Every call is authorised.** A cloud API call is made by a **principal** (a user, a role, a service account) and allowed only if a policy grants it. On AWS, identity-based policies attach to users and roles; resource-based policies attach to resources such as buckets and queues; a role’s **trust policy** is a resource-based policy that says who may assume the role. An explicit deny anywhere overrides any allow. A policy statement names the effect, the actions, the resources and optional conditions.',
            '',
            '**Least privilege.** Grant the actions the workload performs, on the resources it touches. Wildcards in actions (`s3:*`) or in resources (every queue in the account) are the usual excess. AWS recommends starting from what the workload actually does, and IAM Access Analyzer can generate a policy from recorded activity and flag policies that grant external or broad access.',
            '',
            '**No keys in workloads.** AWS’s best practices ask workloads to use temporary credentials through roles rather than long-term access keys. On EC2 or Lambda, the platform delivers role credentials to the code. On Kubernetes (EKS Pod Identity or IAM roles for service accounts), a pod’s service account is associated with a role. Outside AWS, a workload can exchange a token from its own identity provider for role credentials (`AssumeRoleWithWebIdentity`).',
          ].join('\n'),
          mechanism: [
            '**OIDC federation from CI.** GitHub Actions can request a signed OpenID Connect token for a job (the job needs `id-token: write`). AWS validates it against the registered GitHub provider and evaluates the role’s trust policy. GitHub’s guide shows two conditions: the audience (`aud` equals `sts.amazonaws.com`) and the subject (`sub`), which names the repository and the context, for example `repo:example-org/orders:environment:production` or `repo:example-org/orders:ref:refs/heads/main`. The audience says who the token is for; only the subject says which workflow is asking. GitHub notes that repositories created after July 15, 2026 (and older ones renamed or transferred after that date, or opted in) use an immutable subject format that includes owner and repository IDs, so the trust policy must match the format the repository uses.',
            '',
            '**What theft buys an attacker.** A stolen long-lived key works from anywhere until someone revokes it. A stolen session from a role expires on its own, and its use is logged with the role session. Both can do everything the role allows while valid, which is why least privilege on the role matters even with federation.',
          ].join('\n'),
        },
        simplifications: [
          'Permission boundaries, service control policies and session policies, which further limit what a principal can do, are only named here.',
        ],
      },
      {
        id: 'worked-layout',
        type: 'worked-example',
        title: 'Worked example: laying out the network for an order service',
        problem:
          'Lay out an AWS VPC for an order service that must survive the loss of one zone: a public load balancer, application instances, a PostgreSQL primary with a standby, and outbound calls to a payment provider. Choose address ranges and the rules for each flow.',
        assumptions: [
          'The Region has zones a, b and c; the service uses all three.',
          'No other network uses `10.40.0.0/16`.',
          'The application needs at most a few hundred addresses per zone today, with room to grow.',
        ],
        steps: [
          {
            text: 'Give the VPC `10.40.0.0/16` and three subnets per zone: public `/24`, application `/20`, database `/24`.',
            why: 'AWS subnets are zonal, so each tier needs one subnet per zone. A /24 holds 256 addresses and a /20 holds 4,096, so the application tier can grow without renumbering.',
            state: 'public: 10.40.0.0/24, 10.40.1.0/24, 10.40.2.0/24 · app: 10.40.16.0/20, 10.40.32.0/20, 10.40.48.0/20 · db: 10.40.64.0/24, 10.40.65.0/24, 10.40.66.0/24',
          },
          {
            text: 'Check that the ranges do not overlap: the /20 blocks start at multiples of 16 in the third octet (16, 32, 48) and end at .31, .47 and .63; the database /24s start at .64.',
            why: 'Overlapping subnets cannot be created, and overlapping networks cannot be peered later. Checking by hand once is cheap.',
          },
          {
            text: 'Route: public subnets send `0.0.0.0/0` to the internet gateway; each application subnet sends `0.0.0.0/0` to the NAT gateway in its own zone; database subnets have only the local route.',
            why: 'Per-zone NAT keeps a zone failure from cutting the others’ outbound calls and keeps the traffic in its zone.',
          },
          {
            text: 'Write the security group rules for the database and say why they reference groups rather than address ranges.',
            why: 'The database group allows TCP 5432 from the application security group only, and nothing else inbound. Referring to the group means a new application instance in any zone is allowed automatically and nothing else in the 10.40.16.0/20 range is, and the rule survives renumbering. The stateful group allows the replies, so no outbound rule is needed for them.',
            learnerCompletes: true,
          },
          {
            text: 'Leave the subnets on the default network ACL that allows all traffic, and filter with security groups only.',
            why: 'A custom stateless ACL is a second layer that needs rules for replies on ephemeral ports in both directions; add one only if a requirement asks for subnet-level deny rules, and then test outbound calls from every subnet.',
          },
        ],
        result:
          'Nine subnets in three zones, routes that keep the database isolated and outbound traffic in its zone, security groups that chain load balancer → application → database by reference, and no custom ACL to forget about.',
        incorrectApproach: {
          approach: 'Put the database in the public subnets "for now" so developers can connect from their laptops, protected by a security group that allows 5432 from the office address.',
          whyItFails:
            'The database then has a route to the internet, and its safety rests on one rule that someone will widen during an incident. Developer access belongs on a separate path (a bastion or a managed session service) into a subnet that has no internet route.',
        },
      },
      {
        id: 'apply-private-subnet',
        type: 'application',
        title: 'Application: a private worker cannot reach an API',
        item: { kind: 'question', id: 'infra-delivery-019' },
      },
      {
        id: 'apply-cost',
        type: 'application',
        title: 'Application: what cross-zone calls cost',
        item: { kind: 'question', id: 'infra-delivery-020' },
      },
      {
        id: 'transfer-trust',
        type: 'transfer',
        title: 'Transfer: the trust policy of a deployment role',
        item: { kind: 'question', id: 'infra-delivery-021' },
        shift:
          'The policy to review is no longer what a workload may do but who may become it: a trust policy for a role assumed by CI through OIDC federation.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Survive a zone failure by having capacity in several zones and no dependency that lives in one zone only, including NAT.',
          'On AWS, a subnet is in one zone; public means a route to the internet gateway; private subnets go out through a NAT gateway; databases need no route out.',
          'Security groups are stateful and allow-only; network ACLs are stateless and need rules for replies on ephemeral ports.',
          'Traffic between zones and to the internet is billed; prefer zone-aware routing and check current prices on the provider’s pages.',
          'Grant the actions a workload performs on the resources it uses; an explicit deny wins over any allow.',
          'Workloads use roles and short-lived credentials, never stored keys; a federation trust policy must check the subject, not only the audience.',
        ],
      },
    ],
    completion: { attempt: ['apply-private-subnet', 'apply-cost', 'transfer-trust'] },
    resources: [{ kind: 'primer', id: 'infrastructure/delivery-cloud' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '031508b500b99ff9',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched GitHub Actions, AWS, Google Cloud, Azure, Terraform, Argo CD and Flux docs (where Flux pages disagree, no default is asserted); arithmetic and line numbers recomputed; prices illustrative and labelled. Round 2 re-checked each round-1 correction at its source. No human review.",
    },
  },
])
