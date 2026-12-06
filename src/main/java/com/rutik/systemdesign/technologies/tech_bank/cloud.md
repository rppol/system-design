# Cloud services - technology bank

<!-- tech-bank tier: cloud -->

The 137 tools whose PRIMARY role, the first and best-weighted one, sits in
the **Cloud services** tier. A tool appears in exactly one shard and carries all
of its roles here, so Redis is filed under Caching and still declares its
key-value, rate-limiting, broker and semantic-cache roles.

Record format and the full rules: [tech_bank.md](tech_bank.md).

### adk deploy cloud_run
**Short:** Google ADK command that containerizes an agent and deploys it to Cloud Run in a single step.
**Kind:** api
**Lang:** python
**Roles:** cloud/serverless-and-paas @1, llm-apps/agent-framework @2, platform-delivery/container-and-image @3

### Amazon Time Sync Service
**Short:** AWS time source for EC2 over NTP and PTP, accurate to microseconds on supported instances.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1

### Amazon VPC
**Short:** Isolated virtual networks on AWS, with subnets, route tables and gateways.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://aws.amazon.com/vpc/

### Amazon VPC IPAM
**Short:** AWS service that plans and manages IP address pools across Regions and VPCs.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1

### ARC Region switch
**Short:** AWS Application Recovery Controller feature that orchestrates a failover from one Region to another.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, data-access/replication-ha-and-backup @2

### ARC zonal shift
**Short:** AWS Application Recovery Controller feature that moves traffic away from an impaired Availability Zone.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, data-access/replication-ha-and-backup @2

### Athena billing export
**Short:** Querying AWS cost and usage report files with Athena SQL for line-item level spend analysis and chargeback.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, data-stores/warehouse-and-olap @3

The Cost and Usage Report is delivered to an S3 bucket as partitioned Parquet with one row per resource per hour, carrying usage type, unblended, amortized and net costs, reservation and Savings Plan attribution, and a column for every activated cost-allocation tag. Athena queries those files in place through a Glue table, so a chargeback report is a `GROUP BY` over a tag column rather than a pipeline into a warehouse.

Reach for it when Cost Explorer's grouping is too coarse or its retention too short, because the raw report is where per-resource and per-tag questions get answered. The costs are real: the report is large, Athena bills per byte scanned so an unpartitioned query gets expensive fast, and the schema shifts as AWS adds columns. Resources that were never tagged simply cannot be attributed, which is why the tag policy comes first.

### Auto Scaling
**Short:** AWS service that adds and removes compute instances against target metrics or schedules to track demand.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, platform-delivery/kubernetes-and-orchestration @3

An Auto Scaling group is defined by a launch template, a set of subnets and minimum, maximum and desired capacity; it launches instances to reach desired, replaces any failing an EC2 or ELB health check, and balances them across availability zones. Scaling policies drive the desired count: target tracking holds a metric such as average CPU or requests per target at a set point, step scaling reacts to CloudWatch alarm thresholds, and scheduled actions handle known daily or weekly shapes. A mixed-instances policy blends Spot and On-Demand across several types.

It is the mechanism behind self-healing and demand-following capacity for plain EC2 fleets. What it cannot do is scale faster than an instance boots and warms, so a sharp spike still needs headroom or a warm pool. For containers the equivalent decision belongs to ECS service autoscaling or, on Kubernetes, to Cluster Autoscaler or Karpenter, not here.

### AWS App Runner
**Short:** AWS managed service that builds and runs web apps and containers from source or an image.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://aws.amazon.com/apprunner/

### AWS Budgets
**Short:** AWS service setting per-team spend budgets and firing alerts or actions when forecast or actual cost breaches them.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, observability/alerting-and-incident-response @3

A budget is a monthly, quarterly or annual threshold on cost, usage, or reservation and Savings Plan coverage, scoped by account, service, tag or any other cost dimension. Alerts fire when actual spend crosses a percentage of the budget or when the forecast does, and budget actions go further by applying a restrictive IAM policy or service control policy, stopping EC2 and RDS instances, or notifying an SNS topic your own automation subscribes to.

Reach for it as the guardrail on top of tagging, one budget per team or environment, since it is the only native control that speaks before the invoice does. Its granularity is bounded by billing data latency of several hours, so it will not catch a runaway job in its first minutes, and it blocks nothing by default. Cost Anomaly Detection is the complement for unusual spend no budget anticipated.

### AWS CLI
**Short:** Command-line interface for AWS services.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1
**Link:** https://aws.amazon.com/cli/

### AWS CloudTrail
**Short:** AWS audit log of API calls in an account.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1
**Link:** https://aws.amazon.com/cloudtrail/

### AWS Compute Optimizer
**Short:** AWS service that recommends rightsizing and waste reduction from observed resource utilization.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

It reads CloudWatch metrics for EC2 instances, Auto Scaling groups, EBS volumes, Lambda functions and ECS services on Fargate over a rolling lookback, classifies each as under-provisioned, over-provisioned or optimized, and proposes specific alternatives with projected utilization and monthly saving per option. Enabling enhanced infrastructure metrics extends the lookback window and improves the recommendations.

Reach for it as the first pass at rightsizing, because it is free and needs no agent. Its blind spot is memory: without the CloudWatch agent installed it sees only CPU, network and disk, so a memory-bound workload can be labelled over-provisioned when it is not. Treat the output as candidates to verify rather than changes to apply, and read it alongside Cost Explorer's rightsizing view.

### AWS Config
**Short:** AWS service that records resource configuration and evaluates it against rules.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1
**Link:** https://aws.amazon.com/config/

### AWS Control Tower
**Short:** AWS service that sets up a multi-account landing zone with guardrails.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1
**Link:** https://aws.amazon.com/controltower/

### AWS Cost Explorer
**Short:** AWS console and API for spend visibility: cost breakdowns, trends, forecasts and anomaly alerts.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, observability/alerting-and-incident-response @3

Cost Explorer sits over billing data and slices spend by service, account, region, usage type, charge type or any activated cost-allocation tag, at daily or hourly granularity within a rolling retention window, with a forecast. The same queries are available through its API, which is what most internal cost dashboards actually call, and it also produces reservation and Savings Plan coverage and utilization reports plus rightsizing recommendations.

It is the right tool for the question of what changed and where, answered in minutes rather than by building a pipeline. It stops being enough when you need per-resource line items, joins against your own metadata, or history beyond its retention, which is where the Cost and Usage Report queried from Athena takes over. API calls are billed per request, so a dashboard polling it constantly has a cost of its own.

### AWS Data Exports
**Short:** AWS service that exports detailed billing and usage data, including the FOCUS format, to S3.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### AWS Direct Connect
**Short:** Dedicated network link from your premises to AWS.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://aws.amazon.com/directconnect/

### AWS Elemental MediaConvert
**Short:** AWS managed service that transcodes video files into formats for broadcast and streaming.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, applied-ml/vision-speech-and-multimodal @3

### AWS Global Accelerator
**Short:** AWS service with anycast IP addresses that route traffic to the nearest healthy Region.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://aws.amazon.com/global-accelerator/

### AWS Graviton
**Short:** Arm-based server processors that AWS designs for EC2 instances.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://aws.amazon.com/ec2/graviton/

### AWS IPAM
**Short:** AWS IP Address Manager: plans, allocates and audits VPC CIDR blocks across accounts so ranges never overlap.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @2

IPAM models your address space as a hierarchy of pools, a top-level pool per region or business unit subdivided down to the CIDRs individual VPCs draw from, and allocates non-overlapping blocks on request. Integrated with AWS Organizations it discovers existing VPCs, subnets and elastic IPs across every account with their utilization, and it retains historical allocation data so you can see what held an address at a point in time.

Reach for it once address planning has outgrown a spreadsheet, which in practice is the moment you have several accounts plus a Transit Gateway or on-premises connectivity, because overlapping CIDRs are what make peering and hybrid routing unfixable later. It is an allocation and audit plane, not a router: it renumbers nothing already deployed, so its value depends on adopting it before the sprawl, and the advanced tier bills per active address it manages.

### AWS Lambda
**Short:** AWS function-as-a-service: event-triggered, per-request-billed compute with no server management.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1

You supply a zip or a container image and a handler; on an event Lambda starts an execution environment, runs your initialization code once, then invokes the handler per event and keeps the environment warm for reuse. That two-phase model is the entire performance story, since init is the cold start you pay on the first request and on every scale-out, so an SDK client, a database connection or a loaded model belongs outside the handler. Concurrency is one environment per concurrent request, capped per account and tunable per function.

It fits event-driven and spiky work: queue consumers, S3 and stream triggers, glue between services, low-traffic APIs. It fits badly against steady high-throughput services, where the per-millisecond price loses to a container, and against anything needing more than the fifteen-minute execution ceiling or durable local state between invocations.

### AWS Lambda SnapStart
**Short:** Lambda feature that snapshots an initialized runtime and restores it per invocation, cutting JVM-style cold starts.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, runtime-systems/runtime-internals-and-types @3, observability/profiling-and-performance @3

When you publish a version, Lambda runs the function's initialization once, takes a Firecracker microVM snapshot of the initialized memory and disk, encrypts and caches it; an invocation then restores from that snapshot instead of executing init again. It was introduced for Java, where framework startup dominates the cold start, and later extended to other managed runtimes.

Reach for it when initialization is heavy and unavoidable. Two hazards follow from resuming many environments from one snapshot: anything captured at init is now shared and stale, so a connection or a temporary credential opened before the snapshot must be refreshed in a runtime hook, and a random seed or unique id generated at init is identical in every restored environment. Provisioned Concurrency remains the option for a runtime SnapStart does not cover.

### AWS Lambda@Edge
**Short:** AWS service that runs Lambda functions at CloudFront regional edge caches to change requests and responses near the user.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, caching/http-and-cdn-cache @2

### AWS Location Service
**Short:** AWS hosted API for maps, geocoding, reverse geocoding, place search and routing.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1

### AWS Organizations
**Short:** AWS service that groups accounts and applies service control policies.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1
**Link:** https://aws.amazon.com/organizations/

### AWS Predictive Scaling
**Short:** EC2 Auto Scaling mode that forecasts load from history and provisions capacity ahead of the predicted rise, instead of reacting after it.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, observability/alerting-and-incident-response @3

It learns from historical load, forecasts ahead and schedules capacity in advance, which is the thing a reactive policy structurally cannot do: dynamic scaling only adds instances after the metric has already moved, so a fast morning ramp is served by an under-provisioned fleet for as long as boot takes. The two are meant to run together, the forecast setting the floor and reactive rules handling whatever it missed.

It suits a load with a repeating daily or weekly shape and a boot time long enough to matter. It has nothing to offer a launch, a sale or any other step change the history never contained, so run it in forecast-only mode first and compare the prediction against what actually happened before letting it act.

### AWS Pricing Calculator
**Short:** AWS web tool that estimates the cost of EC2, S3, RDS and data transfer.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### AWS PrivateLink
**Short:** AWS service that gives private access to services without the public internet.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://aws.amazon.com/privatelink/

### AWS Savings Plans
**Short:** AWS commitment discount for steady compute usage.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1
**Link:** https://aws.amazon.com/savingsplans/

### AWS SDK
**Short:** AWS client libraries for every major language, with credential resolution, adaptive retries and backoff built in.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1, traffic-edge/rate-limiting-and-resilience @2

Every language SDK shares the same shape: a credential provider chain that tries environment variables, then a shared profile, then container or instance metadata, so code never contains keys and moves between a laptop, CI and an IAM role unchanged; a region resolution chain of the same kind; and per-service clients generated from the service's own API model. Requests are signed with SigV4 and retried under a configurable mode, where the adaptive mode adds client-side rate limiting once a service starts returning throttling errors.

Use the SDK rather than raw HTTP for anything AWS, because signing, pagination, waiters and retry classification are exactly what people get wrong by hand. Know the defaults you inherit: the standard retry count and timeouts are wrong for a latency-sensitive path, and retrying hard against a throttled service makes it worse. Set explicit timeouts and reuse clients, since constructing one per call re-resolves credentials.

### AWS SDK for Java
**Short:** AWS SDK for Java 2.x, with sync and async clients.
**Kind:** tech
**Lang:** java
**Roles:** cloud/cloud-cli-and-sdk @1
**Link:** https://aws.amazon.com/sdk-for-java/

### AWS SDK for JavaScript
**Short:** AWS SDK v3 for JavaScript, with typed paginators and middleware.
**Kind:** tech
**Lang:** js
**Roles:** cloud/cloud-cli-and-sdk @1

### AWS Service Quotas
**Short:** AWS service that shows and raises per-Region service quotas, with an API and alarms.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1

### AWS Sustainability console
**Short:** AWS console that reports the carbon footprint of your AWS use.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### AWS Transit Gateway
**Short:** AWS hub that connects VPCs and on-premises networks.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://aws.amazon.com/transit-gateway/

### AWS VPC
**Short:** AWS virtual private cloud: private IP ranges, subnets, route tables, security groups and NAT.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @2

A VPC is a regional, logically isolated network with a CIDR block you choose, divided into subnets that each sit in one availability zone. Whether a subnet is public or private is not a setting but a consequence of its route table: a route to an internet gateway makes it public, a route to a NAT gateway gives private instances outbound access only. Security groups are stateful and attach to network interfaces, network ACLs are stateless and attach to subnets, and VPC endpoints keep traffic to services such as S3 or DynamoDB off the internet entirely.

Essentially every AWS workload lands in one, so the decisions worth care are the CIDR, which cannot easily be changed and whose overlap with another network blocks peering and hybrid routing later, and the NAT gateway, billed hourly plus per gigabyte processed and a routine surprise on the bill.

### AWS Well-Architected Framework
**Short:** AWS design review framework with pillars and lenses.
**Kind:** spec
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1
**Link:** https://aws.amazon.com/architecture/well-architected/

### AWS Well-Architected Tool
**Short:** AWS console workflow for reviewing a workload against the Well-Architected pillars and tracking remediation items.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1, platform-delivery/infrastructure-as-code-and-config @3

The tool is a structured questionnaire in the console: you define a workload, then answer a fixed set of questions per pillar covering operational excellence, security, reliability, performance efficiency, cost optimization and sustainability, each offering best-practice choices. Whatever you do not select becomes a risk item, high or medium, linked to the guidance behind it, and the whole review is saved as a milestone so a later pass shows what moved. Lenses swap in a question set for a domain such as serverless, SaaS or machine learning.

Its value is that it forces a conversation across pillars nobody would otherwise schedule, and that the output is a tracked remediation list rather than a document. It is self-assessed and point-in-time, so it detects nothing automatically and reflects only how honestly it was filled in; Trusted Advisor, Config and Security Hub are the automated checks that belong beside it.

### az CLIs
**Short:** The Azure command-line interface for creating, inspecting and scripting cloud resources from a shell.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1, platform-delivery/infrastructure-as-code-and-config @3

`az` is a Python-based command tree of the form `az <group> <subgroup> <command>`, talking to Azure Resource Manager. Authentication comes from `az login` or a service principal or managed identity, and the resulting token cache is what the Azure SDKs' `DefaultAzureCredential` and tools such as Terraform pick up. Every command takes `--output json`, `table` or `tsv` plus a JMESPath `--query`, which is how it is used in scripts, and extensions add preview and service-specific command sets.

Reach for it for exploration, one-off operations, and the bootstrap commands other tools depend on, `az aks get-credentials` being the one everybody runs. Resist letting it become how infrastructure is created: imperative commands leave nothing that reproduces an environment, which is what Bicep, ARM templates or Terraform are for. Azure PowerShell covers the same surface if that is the shell your team lives in.

### Azure Budgets
**Short:** Azure Cost Management feature setting per-team or per-subscription spend budgets with threshold alerts and actions.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, observability/alerting-and-incident-response @3

A budget is a Cost Management object scoped to a subscription, resource group, management group or a filtered slice by tag or service, with a monthly, quarterly or annual amount. Alert rules fire at percentages of actual or forecast spend and notify email addresses or an action group, and an action group can run a Logic App, a webhook or an automation runbook, which is how teams wire a budget breach to shutting down a non-production environment.

Use one per team or environment as the guardrail on top of a tagging convention. The limits are the same as every cloud budget: cost data lags by hours so it is not a real-time brake, it blocks no deployment on its own, and it depends entirely on resources being scoped or tagged correctly. Anomaly alerts complement it by catching spend patterns no budget anticipated.

### Azure CLI
**Short:** Command-line interface for Azure.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1
**Link:** https://learn.microsoft.com/cli/azure/

### Azure Container Apps
**Short:** Azure's serverless container platform: run containers with scale-to-zero and KEDA autoscaling, no cluster to manage.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, platform-delivery/container-and-image @2, platform-delivery/kubernetes-and-orchestration @3

Container Apps runs containers on a managed Kubernetes and Dapr foundation you never see. An app declares its image, resources, ingress and a scale rule; the platform gives it an HTTPS endpoint, revisions with traffic split between them for blue-green or canary, and scaling driven by KEDA, so HTTP concurrency, a queue length or any KEDA scaler can take replicas from zero upward. Dapr sidecars are opt-in for service invocation, pub/sub and state.

It sits between a bare container instance and AKS: far less to operate than a cluster, and the right choice for microservices, event consumers and background jobs where scale-to-zero matters more than control. You give up the Kubernetes API, so no CRDs, no operators and no custom controllers, and you accept a cold start on the first request after idling. Reach for AKS when the platform itself is what you are building.

### Azure Functions
**Short:** Microsoft Azure serverless function-as-a-service runtime with event triggers and consumption-based billing.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, apis-frameworks/web-framework-and-http-client @3

Azure Functions is Azure's function-as-a-service runtime. A function declares a trigger — HTTP request, timer, queue or Service Bus or Event Hub message, blob creation — plus input and output bindings, and the platform handles connecting to those services, deserializing the payload and scaling instances out as the backlog grows. The Consumption plan bills per execution and gigabyte-second and scales to zero, which is why cold starts appear; Premium and Dedicated plans keep instances warm and add virtual network integration.

Durable Functions layer stateful orchestration on top of the stateless model, so fan-out/fan-in, retries with backoff and waits for human approval survive process restarts by replaying an event history. Reach for it for event-driven glue and spiky workloads. Steady high-throughput or latency-sensitive services are usually cheaper and more predictable on a container platform.

### Azure Maps
**Short:** Microsoft Azure hosted API for maps, geocoding, search, routing and other location services.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1

### Azure Policy
**Short:** Azure rules that audit and enforce resource configuration.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1
**Link:** https://azure.microsoft.com/products/azure-policy/

### Azure Pricing Calculator
**Short:** Azure web tool that estimates the cost of Azure services.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### Azure SDKs
**Short:** Azure's per-language client libraries, with built-in retry, backoff and throttling behaviour for its managed services.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1, traffic-edge/rate-limiting-and-resilience @2

The current generation follows one design across languages: a client per service, `DefaultAzureCredential` from the Azure Identity library resolving environment variables, a managed identity, the Azure CLI login and a developer tool in a fixed order, and a shared pipeline of policies for retries, logging, distributed tracing and telemetry. Long-running operations return a poller and paged results an iterable, so the same idioms recur in every service client.

Use them rather than calling the REST APIs directly, mainly for the credential chain: identical code runs on a laptop and under a managed identity in production with no key anywhere. What to tune is the retry policy, because a service answering with HTTP 429 and a `Retry-After` header should be respected rather than retried harder, and the defaults are generic. Watch for older packages predating this design, which behave differently.

### Azure Virtual Machines
**Short:** Azure virtual machines in Linux and Windows sizes, with GPU options.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://azure.microsoft.com/products/virtual-machines/

### Azure Virtual Network
**Short:** Azure isolated virtual networks with subnets, peering and gateways.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://azure.microsoft.com/products/virtual-network/

### boto3
**Short:** The AWS SDK for Python: typed clients and resources for S3, DynamoDB, SQS and every other AWS service.
**Kind:** tech
**Lang:** python
**Roles:** cloud/cloud-cli-and-sdk @1, data-stores/object-and-file-storage @2

boto3 exposes two layers over the same API. A `client` is a thin generated interface where every operation maps to an API call and returns raw dictionaries; a `resource` is a higher-level object interface that exists for only some services. Credentials and region come from botocore's chain, so nothing is hardcoded. The parts people miss are paginators, because most list operations truncate at a page and silently omit the rest, and waiters, which poll a resource until it reaches a state.

It is the default for AWS work in Python and is already present in the Lambda Python runtime. Clients are expensive to construct and safe to share between threads, so build one per process rather than per call, while resources are not thread-safe. Set explicit connect and read timeouts and a retry mode through `botocore.config.Config`, since the defaults are generous enough to hang a request path.

### Cloud Carbon Footprint
**Short:** Open-source tool that estimates the carbon emissions of cloud use across several providers.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### Cloud NAT
**Short:** Google Cloud managed outbound NAT for instances without external IPs.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://cloud.google.com/nat/docs/overview

### Cloud Run
**Short:** Google Cloud's serverless container runtime: request-driven autoscaling from zero with no cluster to manage.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, platform-delivery/container-and-image @2

You give Cloud Run a container image that listens on the port named in the `PORT` environment variable; it runs the container behind a managed HTTPS endpoint with a certificate, autoscales instances by concurrent requests, and scales to zero when idle. Unusually for a serverless platform, one instance handles many concurrent requests, so an efficient asynchronous server serves far more traffic per instance than a per-request model would. Revisions are immutable and traffic can be split between them by percentage or pinned by tag, which is how canaries and rollbacks work.

Reach for it for HTTP services, webhooks and event consumers where you want a container without a cluster, with jobs covering run-to-completion work. Cold starts are the standing cost, mitigated by a minimum instance count at the price of scale-to-zero, and CPU is throttled outside a request unless you keep it always allocated, which is what breaks background threads people assumed were still running.

### Cloud Run functions
**Short:** Google Cloud's function-as-a-service, now a deployment mode of Cloud Run: event- or HTTP-triggered code with no server.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1

You deploy a single function with a trigger, either an HTTP endpoint or an event source such as a Pub/Sub message or an object written to a bucket, and the platform builds the container, routes invocations to it, adds instances as concurrency rises and removes them when traffic stops. Billing follows invocations and the memory-seconds consumed, so an idle service costs nothing. The product was renamed from Cloud Functions once it moved onto the same serverless container infrastructure as Cloud Run, which is why the two converged in configuration and limits.

Reach for it for event-driven glue: reacting to a storage event, handling a webhook, running a small scheduled job. What pushes work off it is a cold start budget you cannot meet, a request duration or a memory ceiling you exceed, or a service with steady high traffic, where a long-running container is both cheaper and more predictable.

### Cloud WAN
**Short:** AWS managed global WAN that links Regions and on-premises sites with segments and policy.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1

### Cloudflare Pages
**Short:** Cloudflare static hosting with atomic deploys and per-branch previews.
**Kind:** tech
**Lang:** js
**Roles:** cloud/serverless-and-paas @1

### Cloudflare Workers
**Short:** Cloudflare edge platform that runs JavaScript in workerd isolates, with KV, D1 and Durable Objects.
**Kind:** tech
**Lang:** js
**Roles:** cloud/serverless-and-paas @1

### CloudFront Functions
**Short:** Lightweight JavaScript functions that run at every CloudFront edge location for header rewrites, redirects and cache key changes.
**Kind:** tech
**Lang:** js
**Roles:** cloud/serverless-and-paas @1, caching/http-and-cdn-cache @2

### CloudTrail
**Short:** AWS service recording every API call in the account as an auditable event log for forensics and compliance.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1, observability/logging @2, security/privacy-and-compliance @3, security/supply-chain-and-runtime-security @3

It records control-plane API calls — who, from which address, with which credentials, against which resource, and whether the call was denied — as JSON events delivered to an S3 bucket and optionally to CloudWatch Logs and EventBridge. Management events are recorded by default with ninety days of console history, while data events covering object-level access and function invocations are opt-in because their volume is far higher.

Reach for it whenever the question is what changed and who changed it, since an incident's root cause is often a console action nobody mentioned and compliance regimes require the trail regardless. Deliver to a locked bucket in a separate account with log file validation enabled, because stopping the trail is an attacker's first move. It is not application logging and it is not real time, so expect minutes of delay.

### CloudZero
**Short:** Cloud cost platform that reports spend as unit cost per customer or feature.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1
**Link:** https://www.cloudzero.com/

### CoreWeave
**Short:** GPU cloud for AI training and inference.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://www.coreweave.com/

### Cost allocation tags
**Short:** Cloud resource tags activated for billing so spend can be attributed to a team, service or environment.
**Kind:** concept
**Lang:** *
**Roles:** cloud/finops-and-cost @1

A cost allocation tag is an ordinary resource tag that has additionally been activated in the billing console, which is the step everyone forgets: until activation the tag exists on the resource but never appears as a column in cost reports, and activation is not retroactive. Two kinds exist, user-defined tags you apply and provider-generated ones such as the creating service, and both flow into the detailed billing report where one column per activated key lets spend be grouped by team, service or environment.

They are the foundation of any chargeback model and they fail in predictable ways. Keys are case-sensitive, so two spellings become two columns that each hold half the answer; not every resource type supports them, and shared costs such as data transfer, NAT gateways and support charges attach to nothing; and a resource created untagged can rarely be attributed after the fact. Enforce keys at creation through an organization tag policy or an IaC module rather than auditing later.

### Cost Anomaly Detection
**Short:** AWS service that models normal spend per account or service and alerts on statistically unusual cost spikes.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, observability/alerting-and-incident-response @2

It builds a model of normal spend for each monitor you define, whether a whole account, a single service, a cost category or a tag-based slice, and evaluates recent charges against that baseline, raising an anomaly with a magnitude, a suspected root cause and a time window rather than a simple threshold breach. Alert subscriptions deliver those individually or as a daily or weekly digest, with an impact threshold so trivial deviations stay quiet.

It catches the class of problem budgets cannot: a change that is unusual rather than over a number, such as one service tripling while total spend is still under budget. Two limits matter, in that billing data lags by up to a day so this is detection after the fact rather than prevention, and a genuinely new workload looks exactly like an anomaly until the baseline adapts. Pair it with budgets, which cover the case it does not.

### Cost Optimization Hub
**Short:** AWS hub that gathers rightsizing and savings recommendations across accounts.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### CUDs
**Short:** Google Cloud committed use discounts: lower rates in exchange for a one- or three-year usage commitment.
**Kind:** concept
**Lang:** *
**Roles:** cloud/finops-and-cost @1

Google Cloud sells two shapes. A resource-based commitment pledges a quantity of vCPUs and memory in a specific region and machine family for one or three years and discounts that capacity; a spend-based commitment pledges an hourly dollar amount on a service and applies across machine types and regions. Neither reserves capacity, since they are billing constructs rather than a guarantee that an instance is available, and discounts apply automatically to matching usage rather than to named instances.

Buy them for the steady baseline you are certain of, and leave the variable layer on-demand or Spot. The risk is that a resource-based commitment is largely non-cancellable and tied to a family and region, so a migration to a newer machine type or another region leaves you paying for capacity you no longer use; flexible spend-based commitments trade a smaller discount for far less lock-in. Measure the trough of your usage, not the average, before committing.

### Deno Deploy
**Short:** Deno serverless platform that runs JavaScript in isolates at edge locations.
**Kind:** tech
**Lang:** js
**Roles:** cloud/serverless-and-paas @1

### DigitalOcean
**Short:** Developer cloud with droplets, managed databases and Kubernetes.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://www.digitalocean.com/

### Direct Connect
**Short:** AWS dedicated private network link between on-premises data centres and a VPC, bypassing the public internet.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @2

Direct Connect is a physical cross-connect from your router to an AWS router at a colocation facility, either a dedicated connection at 1, 10 or 100 Gbps or a smaller slice through a partner. On top of the physical link you create virtual interfaces: a private one reaches a VPC through a Direct Connect gateway, a transit one reaches a Transit Gateway, and a public one reaches AWS public endpoints. Routing is BGP, so failover and path preference are yours to configure.

Reach for it for consistent latency and high sustained throughput between a data centre and AWS, and because data transfer out over Direct Connect is billed far below internet egress, which for large steady volumes is often the whole business case. The costs are lead time measured in weeks, a port fee whether you use it or not, and no redundancy from a single connection; a site-to-site VPN is the fast, cheap alternative and the usual backup path.

### EC2
**Short:** AWS elastic compute: virtual machines, instance families, auto scaling groups and spot capacity.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1

An instance is a virtual machine launched from an AMI onto a chosen instance type, where the family letter encodes its bias toward general purpose, compute, memory, storage or accelerators, and the generation and size follow. Storage is either an EBS volume over the network, which survives a stop, or instance store on local NVMe, which does not. Purchase options are the real cost lever, spanning on-demand by the second, Spot at a steep discount with a short interruption notice, and Savings Plans or reservations for the committed baseline. Instance metadata plus an attached IAM role supplies credentials with no key on disk.

It remains the right answer when you need control of the operating system, a specific kernel, licensed software, or long-running processes a function cannot host. What it costs is everything above the hypervisor, since patching, image building, autoscaling and configuration management are yours. For a stateless container, ECS, EKS or Lambda removes most of that.

### EC2 Capacity Blocks
**Short:** AWS option to reserve GPU or accelerator capacity for a fixed future time window.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1

### EC2 Instance Metadata Service
**Short:** AWS service on each EC2 instance that gives role credentials and metadata, with session-token access.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, security/authentication-and-identity @3

### EC2 Spot Instances
**Short:** Spare EC2 capacity at a discount, with a two-minute interruption notice.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://aws.amazon.com/ec2/spot/

### Egress-only internet gateway
**Short:** AWS VPC gateway that allows outbound-only IPv6 traffic from private subnets.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1

### Fastly Compute
**Short:** Fastly edge platform that runs WebAssembly services close to users.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, caching/http-and-cdn-cache @2

### Firebase
**Short:** Google app platform with hosting, auth, Firestore and functions.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://firebase.google.com/

### Fly.io
**Short:** Platform that runs app containers as Firecracker VMs in regions near users.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://fly.io/

### Fly.io Machines
**Short:** Fly.io's API-driven microVMs that boot in under a second, used for per-request sandboxes and agent workloads.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, llm-apps/agentic-environments @2

A Machine is a Firecracker microVM created directly through an API from an OCI image, with a chosen CPU, memory and region and an explicit lifecycle you drive: start, stop, destroy. A stopped machine can be woken by an incoming request in well under a second because its state is suspended rather than rebuilt, and billing follows running time, so an idle stopped machine costs only its volume. Machines are placed in named regions close to users and each gets a private address on a WireGuard mesh.

Reach for it when you want per-tenant or per-session compute, such as a sandbox for an agent, a preview environment or a stateful session, that you can create and destroy programmatically without a scheduler. The tradeoff is that you are the scheduler: nothing places, heals or scales machines unless you write it or move up to the higher-level app abstraction, and a machine stays pinned to the region and volume it was created with.

### FOCUS
**Short:** FinOps Open Cost and Usage Specification: one schema that normalizes AWS, Azure, GCP and SaaS billing exports into a single table.
**Kind:** spec
**Lang:** *
**Roles:** cloud/finops-and-cost @1

Every provider invented its own billing export, with its own column names, granularity and way of expressing a discount, which is why multi-cloud cost reporting has always begun with a bespoke normalization layer. FOCUS fixes the columns and their meanings -- billing period, account, service, charge category, the billed and the amortized cost -- so one query reads every provider's export.

It is published by the FinOps Foundation, and providers emit it alongside their native format. The value appears once there is more than one bill to reconcile; on a single cloud, that provider's own export already answers the question.

### gcloud
**Short:** Google Cloud's CLI for creating, inspecting and scripting every GCP resource and service.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1, workbench/terminal-and-shell @3

`gcloud` is organized as `gcloud <group> <command>` over the same APIs the console uses, with `--format` and `--filter` on essentially every command for scripting. Named configurations hold a project, region and account so switching context is one command, and the distinction between `gcloud auth login` and `gcloud auth application-default login` is worth internalizing, since the first authenticates the CLI while the second writes the credentials client libraries and Terraform pick up. Components such as `kubectl` and beta command sets install through it.

Reach for it for exploration, one-off administration and the credential bootstrapping other tools depend on, with `gcloud container clusters get-credentials` the command everyone runs. Resist building environments with it, because imperative commands leave no reproducible artifact, which is what Terraform or Config Connector is for.

### gcloud CLI
**Short:** Command-line interface for Google Cloud.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1
**Link:** https://cloud.google.com/sdk/gcloud

### GCP Budgets
**Short:** Google Cloud budget objects that track per-team spend against a threshold and fire alerts or automation.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, observability/alerting-and-incident-response @3

A budget is a Cloud Billing object scoped to a billing account and optionally filtered to projects, services, labels or a credit treatment, set either to a fixed amount or to last period's spend. Threshold rules fire on actual or forecast spend at percentages you choose, and beyond email they can publish to a Pub/Sub topic, which is the interesting path because a function subscribing to it can act, up to detaching the billing account from a project to hard-stop a runaway.

Use one per project or team on top of a label convention. The usual caveats apply: cost data is not real time, a budget is an alert rather than a cap by default, and the Pub/Sub shutdown pattern is powerful enough to take down production if pointed at the wrong project. Quotas are the mechanism that actually limits consumption; budgets tell you it happened.

### GCP client libraries
**Short:** Google Cloud's official SDKs, shipping default retry, backoff and deadline behaviour you tune rather than rewrite.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1, traffic-edge/rate-limiting-and-resilience @2

Google publishes two generations and knowing which you hold matters: the older discovery-generated libraries are produced uniformly from API description documents, while the newer Cloud Client Libraries are handwritten per service over gRPC with idiomatic types. Credentials come from Application Default Credentials, which checks an environment variable, then the gcloud user credentials, then the metadata server on a Compute Engine, GKE or Cloud Run workload, so attaching a service account to the workload replaces a key file entirely. Retry, timeout and backoff are configured per call or per client, and gRPC channels are pooled and reused.

Prefer the Cloud Client Library for any service that has one. The default retry policy only retries operations the service declares idempotent, so a write that fails ambiguously is yours to make safe, and deadlines should be set explicitly because an unbounded gRPC call waits far longer than any user will.

### GCP Cloud Quotas
**Short:** Google Cloud service that shows and adjusts quotas for projects, folders and organizations.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1

### GCP Pricing Calculator
**Short:** Google web tool that estimates the cost of Google Cloud services.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### Google App Engine
**Short:** Google managed platform that runs web apps from source.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://cloud.google.com/appengine

### Google Cloud DNS
**Short:** Google Cloud managed authoritative DNS.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1
**Link:** https://cloud.google.com/dns

### Google Cloud Resource Manager
**Short:** Google Cloud hierarchy of organizations, folders and projects, with organization policies.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1
**Link:** https://cloud.google.com/resource-manager

### Google Cloud Run functions
**Short:** Google Cloud event-driven functions that run your code without servers.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://cloud.google.com/functions

### Google Compute Engine
**Short:** Google Cloud virtual machines, with GPU and custom machine types.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://cloud.google.com/products/compute

### Google Maps Platform
**Short:** Google hosted APIs for maps, geocoding, places search and routing.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1

### Google Public NTP
**Short:** Google public NTP service that serves time with a 24-hour leap smear.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1

### GSF SCI
**Short:** Green Software Foundation standard that scores the carbon intensity of software.
**Kind:** spec
**Lang:** *
**Roles:** cloud/finops-and-cost @1

### Heroku
**Short:** Salesforce platform that runs apps from a git push, with add-ons.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://www.heroku.com/

### Hetzner Cloud
**Short:** Low-cost cloud servers from a European provider.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://www.hetzner.com/cloud

### Hyper-V
**Short:** Microsoft type 1 hypervisor in Windows and Windows Server that runs virtual machines.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, runtime-systems/memory-processes-and-os @2

### IBM Cloudability
**Short:** Third-party FinOps platform for multi-cloud cost allocation, rightsizing recommendations and IaC cost estimates.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, platform-delivery/infrastructure-as-code-and-config @3

IBM Cloudability ingests billing data from AWS, Azure and Google Cloud and normalizes it into one model so multi-cloud spend can be compared and allocated. Its differentiator is business mapping rather than raw tags: rules attribute untagged and shared costs such as support charges, data transfer and a shared cluster to teams and products, which is what makes a chargeback number defensible. It also tracks reservation and commitment coverage and recommends purchases and rightsizing.

Reach for it in an organization with several clouds and a finance function whose allocation has to survive scrutiny. The costs are a commercial contract usually priced against spend, an integration effort, and allocation rules that need an owner or they drift. On a single cloud, that provider's native cost tooling plus an enforced tagging policy usually answers the same questions; Kubernetes-level allocation is better served by OpenCost or Kubecost.

### Infracost
**Short:** Estimates the monthly cost delta of a Terraform change and posts it as a comment on the pull request.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, platform-delivery/infrastructure-as-code-and-config @2, platform-delivery/ci-cd-and-release @3

It parses a Terraform plan, matches the resources against cloud price lists, and prints the monthly cost of the change -- previous total, new total, and the diff -- for every resource whose price it can determine. In CI it posts that breakdown as a pull-request comment, so cost review happens where the change is reviewed rather than on a bill six weeks later, and a policy can fail the build when the diff exceeds a threshold. The honest limitation is usage-based pricing: data transfer, S3 requests and Lambda invocations have no cost until you declare expected usage in a usage file, so an estimate is a floor for anything not billed purely by the hour. Reach for it the moment infrastructure changes are made by people who never see the bill.

### Kubecost
**Short:** Allocates Kubernetes spend to namespaces, workloads and teams, and flags idle or oversized requests.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, platform-delivery/kubernetes-and-orchestration @2

Kubecost joins Kubernetes usage with cloud billing: it reads pod resource requests and actual usage from Prometheus, works out each pod's share of its node's cost, adds attached volumes, load balancers and network transfer, and rolls the result up by namespace, controller, label or team. Because it holds both requests and usage it can quantify the gap between them, which is where the idle spend in most clusters lives, and it recommends request changes and cluster-level savings such as different instance types or Spot.

Reach for it when a shared cluster's bill has to be attributed to the teams inside it, which no cloud cost tool can do since it sees only nodes. Its numbers are estimates, because shared and idle capacity is allocated by a rule you choose and accuracy depends on the billing integration being connected. OpenCost is the CNCF project at its core and is free; the commercial product adds long-term storage, multi-cluster aggregation and support.

### Lambda Cloud
**Short:** GPU cloud with on-demand instances and clusters.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://lambda.ai/

### Lambda Powertools
**Short:** AWS utility library for Lambda handlers: structured logging, tracing, metrics, idempotency and batch processing.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, observability/tracing-apm-and-llm-observability @2, observability/logging @2, traffic-edge/rate-limiting-and-resilience @3

Powertools is a per-language library of the handler concerns everybody re-implements: a logger emitting JSON with the request id and cold-start flag injected, a tracer wrapping the tracing SDK around handlers and clients, a metrics utility writing Embedded Metric Format so CloudWatch derives metrics from a log line with no extra API call, an idempotency decorator persisting a hash of the payload so a retried event is not processed twice, batch processing that reports partial failures so only the failed records return to the queue, plus cached parameter fetching and typed event classes.

Reach for it on any nontrivial function, since the idempotency and partial-batch-failure utilities in particular fix bugs that are easy to get wrong and hard to notice. The costs are package size and the cold-start time of the extra imports, plus a set of conventions your code now follows. It is provider-specific by design, so a codebase meant to run elsewhere should keep its own abstractions.

### LocalStack
**Short:** Local emulator of AWS services for development and tests.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-cli-and-sdk @1
**Link:** https://www.localstack.cloud/

### Modal
**Short:** Serverless container/GPU cloud for on-demand training, inference and sandboxed agent execution.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, llm-apps/agentic-environments @2, ml-lifecycle/ml-platform-and-pipelines @3

You write a Python function, decorate it with the container image, GPU type, timeout and concurrency it needs, and Modal builds the image and runs it remotely; replicas scale out with demand and back to zero when idle, billed by execution time. Volumes and network file systems hold model weights between runs, and sandboxes execute untrusted code — including code an agent generated — in an isolated container rather than in your process.

That pricing shape fits spiky work: a fine-tune that needs an H100 for two hours, a batch inference sweep over a dataset, an endpoint with bursty traffic. It fits steady work badly — once a GPU is busy most of the day, a reserved or committed instance is cheaper than per-second serverless — and cold starts matter, because pulling and loading tens of gigabytes of weights is time your first request pays for unless you keep containers warm.

### NAT gateway
**Short:** AWS managed NAT service that lets private subnets reach IPv4 services.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1

### NCC
**Short:** Google Cloud Network Connectivity Center - a hub-and-spoke control point for connecting many VPCs and on-prem sites.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @2

Network Connectivity Center models connectivity as a hub with spokes, where a spoke is a VPC, a Cloud VPN tunnel, a Cloud Interconnect attachment or a router appliance instance. Attaching spokes to a hub gives transitive reachability between them, which plain VPC peering explicitly does not provide, and route exchange between spokes is handled through Cloud Router and BGP rather than by hand-maintained routes in every network.

Reach for it once the number of VPCs and on-premises sites makes a full mesh of peerings unmanageable, or the moment a hybrid site needs to reach more than one VPC. The constraints are familiar to any hub-and-spoke design: overlapping CIDRs still cannot be joined, so address planning comes first, and centralizing traffic through a hub concentrates both cost and failure. Shared VPC is the simpler answer when the real requirement is one network shared across projects.

### Nebius
**Short:** GPU cloud for AI workloads.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://nebius.com/

### Netlify
**Short:** Static hosting and deploy platform with deploy previews.
**Kind:** tech
**Lang:** js
**Roles:** cloud/serverless-and-paas @1

### OpenCost
**Short:** CNCF project allocating cloud spend to Kubernetes namespaces, workloads and labels from usage metrics.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1, platform-delivery/kubernetes-and-orchestration @2

OpenCost computes the cost of a Kubernetes workload from two inputs: what each node costs, taken from the cloud provider's pricing API or a custom price sheet, and what each pod consumed of it, from Prometheus metrics on requests and usage over time. It allocates node cost across pods, adds persistent volumes, load balancers and network transfer where those can be attributed, and exposes the result by namespace, controller, label or any aggregation through an API and a Prometheus metric.

Reach for it because a cloud bill stops at the node and nothing in a provider's cost explorer knows that one namespace is responsible for most of a cluster. It needs Prometheus and a working pricing source, it produces estimates rather than invoice-accurate figures, and how idle and shared capacity is attributed is a policy choice you make. It is the CNCF specification and reference implementation behind Kubecost, whose commercial product adds retention, multi-cluster views and a supported UI.

### Oracle Cloud Infrastructure
**Short:** Oracle public cloud with bare-metal servers and GPU clusters.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1
**Link:** https://www.oracle.com/cloud/

### Organizations Tag Policy
**Short:** AWS Organizations policy standardizing resource tag keys and values so cost attribution can be enforced.
**Kind:** tech
**Lang:** *
**Roles:** cloud/landing-zone-and-governance @1, security/authorization-and-policy @2

A tag policy is an AWS Organizations policy attached to the root, an organizational unit or an account, declaring the canonical spelling of a tag key, the values it may take, and the resource types the rule covers. Attached in reporting mode it produces non-compliance findings in Resource Groups; with enforcement enabled for specified resource types, an operation that would create or tag a resource with a non-compliant value is refused outright.

Reach for it because tag-based cost allocation dies of case sensitivity, where three spellings of the same key become three columns in the billing report and none of them adds up. A tag policy fixes the vocabulary centrally instead of asking every team to remember it. Two limits: it governs the tags that are applied rather than whether anything is tagged at all, so pair it with a service control policy or an IaC module that requires the tag, and enforcement covers only the resource types you list.

### PrivateLink
**Short:** AWS PrivateLink: expose or consume a single service privately over VPC endpoints, never traversing the internet.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, traffic-edge/service-mesh-and-discovery @2

An interface VPC endpoint is an elastic network interface in your own subnet with a private address, and it fronts either an AWS service or a service another account published behind a Network Load Balancer. Traffic to it never touches an internet gateway or a NAT gateway, security groups on the interface control who may use it, and an endpoint policy can restrict which API actions and resources are permitted through it.

Reach for it for private access to AWS APIs from isolated subnets and for consuming partner services without peering. Two practical points dominate: private DNS must be enabled or configured so the service's normal hostname resolves to the endpoint, otherwise clients silently keep using the public path, and interface endpoints carry an hourly charge per availability zone plus data processing, which becomes significant across many services and accounts. Gateway endpoints for S3 and DynamoDB are free where they apply.

### Provisioned Concurrency
**Short:** AWS Lambda setting keeping a number of execution environments warm, removing cold-start latency for a standing fee.
**Kind:** api
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, observability/profiling-and-performance @3

### PSC
**Short:** Google Private Service Connect: exposes one service privately across VPCs or projects without public IPs or peering.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, traffic-edge/service-mesh-and-discovery @2

A producer publishes a service attachment in front of an internal load balancer, and a consumer creates an endpoint reserving an internal address in their own VPC that points at it. Connections travel Google's network and reach the producer from a dedicated NAT subnet, which is what allows two organisations with identical private ranges to connect without renumbering anything. The producer explicitly accepts or rejects each consumer project, so exposure is a per-consumer decision rather than a network-wide one.

Reach for it for consuming Google APIs privately, for reaching managed services such as Cloud SQL, and for publishing your own service to other projects or customers without peering. The same caveats apply as elsewhere: an endpoint per service to create and pay for, DNS entries so the intended name resolves privately, and a deliberately one-way connection. Where two networks genuinely need full mutual reachability, VPC peering or a connectivity hub is the right tool.

### Railway
**Short:** Platform that deploys from a repository, with managed databases.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://railway.com/

### Render
**Short:** Platform for web services, workers, cron jobs and Postgres.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1
**Link:** https://render.com/

### RIs
**Short:** Reserved instances: a one- or three-year capacity commitment traded for a large discount on cloud compute.
**Kind:** concept
**Lang:** *
**Roles:** cloud/finops-and-cost @1

A reserved instance is a billing commitment rather than reserved hardware, unless you explicitly buy a zonal form that includes a capacity reservation. You pledge one or three years against a particular configuration of instance family, size, region, tenancy and platform, and the discount applies automatically to any matching running instance. Standard reservations discount most and can only be resold on a marketplace, convertible ones discount less and can be exchanged for a different family, and payment is all upfront, partial or none with the rate improving accordingly.

Buy against the baseline you are confident will still exist in a year, and cover the variable layer with on-demand or Spot. The exposure is that a commitment outlives your architecture, so a move to a newer instance family, a shift to containers or serverless, or a workload that simply shrinks leaves you paying for nothing. Savings Plans are the more flexible successor for compute, committing to an hourly dollar amount rather than a shape.

### Route 53 Resolver
**Short:** AWS DNS resolver inside a VPC, with DNS64 for IPv6-only workloads.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, traffic-edge/service-mesh-and-discovery @2

### RunPod
**Short:** GPU cloud renting on-demand and spot A100/H100 pods and serverless endpoints for training and inference.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, model-training/fine-tuning-and-peft @3

RunPod rents GPU capacity in two shapes. Pods are containers with one or more attached GPUs that you keep running and reach over SSH or a proxied HTTP port, drawn either from a secure tier in dedicated data centres or a cheaper community tier of third-party hosts. Serverless endpoints instead scale worker containers per request behind a queue, so an idle endpoint costs nothing between requests. Network volumes persist model weights across pods, and interruptible instances trade a lower rate for eviction.

Reach for it when hyperscaler GPU pricing or availability is the blocker, which covers experiments, fine-tunes and inference endpoints with bursty traffic. Weigh what is missing before putting production on it: the compliance posture, networking, identity model and managed data services of a major cloud are not there, community-tier hosts vary in reliability, and cold starts on serverless endpoints are dominated by pulling and loading model weights unless workers stay warm.

### Savings Plans
**Short:** AWS commitment-based discount: pledge an hourly spend for 1-3 years in exchange for lower compute rates.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

A Savings Plan commits you to a dollar amount of compute spend per hour for one or three years, and AWS applies the discounted rate to matching usage up to that amount while billing anything above it at on-demand rates. Compute Savings Plans are the flexible kind and cover EC2 across any instance family, size, region and operating system plus Fargate and Lambda; EC2 Instance Savings Plans discount more deeply but tie you to one instance family in one region. Payment is all upfront, partial or none, with the rate improving accordingly.

They are the default choice over reserved instances for compute now, because the commitment is to spend rather than to a shape, so refactoring from EC2 onto Fargate does not strand it. The commitment is still non-cancellable and non-transferable, so size it against the trough of your usage rather than the average, and layer it: cover the stable baseline with a plan, the predictable middle with on-demand, and the burst with Spot.

### SkyPilot
**Short:** Runs training and serving jobs on whichever cloud has the cheapest available GPUs, with spot recovery and queuing.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, model-training/distributed-training @2, ml-lifecycle/ml-platform-and-pipelines @3

You describe a job in YAML, naming the resources it needs as a GPU type and count, its setup commands, its run command, and which files or storage to mount, and SkyPilot queries the clouds and regions you hold credentials for, finds where that shape is actually available and cheapest, provisions there, syncs the code and runs. It manages the cluster lifecycle afterwards, autostopping idle machines, and its managed-job mode runs on spot capacity with automatic recovery, so a preempted instance is replaced elsewhere and the job resumes from the last checkpoint your code wrote.

Reach for it when accelerator availability rather than price alone is the binding constraint, because taking a GPU in whichever region has one is often the difference between training this week and next. Two honest caveats: recovery only works if your training loop checkpoints to object storage frequently, and multi-cloud means multi-cloud egress plus several sets of credentials and quotas to keep in order.

### SnapStart
**Short:** AWS Lambda feature snapshotting an initialized environment and restoring it, removing cold-start init.
**Kind:** tech
**Lang:** *
**Roles:** cloud/serverless-and-paas @1, runtime-systems/runtime-internals-and-types @3, observability/profiling-and-performance @3

SnapStart is enabled per function and applies to published versions and their aliases rather than to the unpublished latest, so the snapshot is taken at publish time and each deploy produces a new version. The runtime exposes before-checkpoint and after-restore hooks, so a function can flush or close resources before the snapshot is taken and re-establish them when an environment is restored from it.

The practical checklist is what to distrust after a restore: open sockets and connection pools, cached temporary credentials, anything time-based, and anything that must be unique per environment, since every restored environment resumes from identical memory and would otherwise generate the same value. It buys latency rather than money, and a function whose initialization is already trivial gains nothing from it.

### Spot
**Short:** Interruptible spare cloud capacity at a steep discount, reclaimable with short notice.
**Kind:** concept
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1

Spot capacity is a cloud provider's unused inventory, sold at a large discount on the condition that it can be reclaimed when the provider needs it back, with a short warning of about two minutes on AWS and less on some other providers. Price varies by instance type, region and availability zone, and so does the interruption rate, which is why the practical strategy is diversification: accept several instance types across zones so a shortage in one pool does not take the whole fleet at once.

Reach for it for anything interruptible and replaceable, such as stateless capacity behind a load balancer, batch and CI jobs, training runs that checkpoint, or Kubernetes nodes carrying workloads with disruption budgets. Do not put a stateful singleton, a database or a deadline-bound job on it without a fallback. The engineering cost is real, since handling the termination notice, draining gracefully and checkpointing are all work you would not otherwise do, which is why only workloads designed for it actually realize the savings.

### Spot Fleet
**Short:** AWS request for a pool of interruptible spot instances across types and AZs at a steep discount.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1

A Spot Fleet request asks for a target capacity, expressed in instances or in vCPU or memory units, together with a set of launch specifications describing acceptable instance types, sizes and subnets, and the fleet then chooses where to place capacity according to an allocation strategy. That strategy is the decision that matters, because capacity-optimized strategies pick pools with the deepest spare capacity and lower the interruption rate far more than chasing the lowest price does. A fleet can mix Spot and On-Demand so a baseline stays guaranteed, and it replaces interrupted instances automatically.

Reach for it for large interruptible fleets such as batch, rendering or CI runners, where diversification across pools is the whole point. Note that AWS now steers most use cases toward EC2 Fleet and toward Auto Scaling groups with a mixed-instances policy, which subsume the same capability with better integration, and that on Kubernetes Karpenter makes the equivalent decisions directly from pending pods.

### SR-IOV
**Short:** PCIe standard that splits one physical device into virtual functions that VMs or containers use directly.
**Kind:** spec
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, runtime-systems/io-networking-and-syscalls @2

### Tanzu CloudHealth
**Short:** Third-party FinOps platform for multi-cloud cost visibility, allocation, and pre-deploy IaC cost estimates.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

Tanzu CloudHealth ingests billing and usage data from multiple clouds and organizes it into perspectives, its own grouping construct that assigns every resource to a business dimension such as team, product or environment from tags, account membership and rules. Because a perspective also covers resources that are untagged or shared, the allocation adds up to the whole bill rather than the tagged subset, and the same model drives budgets, reports and policy-based alerts.

Reach for it when cost reporting must satisfy finance across more than one cloud and native tools cannot express the organizational structure. It is a commercial platform with an onboarding project attached, and its numbers are only as good as the perspectives someone maintains. For a single-cloud estate, the provider's own cost explorer plus enforced tagging costs nothing and answers the same questions.

### Transit Gateway
**Short:** AWS hub-and-spoke router connecting many VPCs, VPNs and Direct Connect links without a mesh of peering connections.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @2

A Transit Gateway is a regional router that VPCs, site-to-site VPNs and Direct Connect gateways attach to, replacing a quadratic mesh of peerings with hub-and-spoke. Unlike peering it is transitive, and the control it gives you is route tables, several per gateway, with each attachment associated to one and propagating its routes into others, so isolation patterns such as a shared-services VPC every spoke can reach while spokes cannot reach each other are expressed there. Peering between gateways extends the same model across regions.

Reach for it once there are more than a handful of VPCs or any hybrid connectivity, because retrofitting it later means renumbering and re-routing. Two costs to model: it bills per attachment-hour plus per gigabyte processed, which for chatty cross-VPC traffic is materially more than peering, where in-region data transfer is cheaper; and overlapping CIDRs remain unroutable, so address planning still comes first. For two VPCs that only talk to each other, plain peering is cheaper and simpler.

### Trusted Advisor
**Short:** AWS advisory service flagging idle resources, rightsizing opportunities and security or limit risks.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1

Trusted Advisor runs a fixed set of automated checks against an account and groups the findings into cost optimization, performance, security, fault tolerance, service limits and operational excellence, each with a status and the specific resources involved, whether an idle load balancer, an underutilized instance, an unassociated elastic IP, a security group open to the world or a quota you are approaching. The full check set requires a Business or Enterprise support plan, while a smaller core set is available to every account.

Reach for it as the free, no-setup first sweep of an account, especially the service-limit checks, which catch the quota you are about to hit before a deploy fails on it. It is generic by design, since the recommendations know nothing about your architecture, so an idle resource may be a deliberate standby and the cost checks are shallower than Compute Optimizer's or Cost Explorer's rightsizing view. Treat it as a checklist rather than an audit; Security Hub and Config are the deeper controls for the security findings.

### Vantage
**Short:** Cost reporting and optimization across cloud providers.
**Kind:** tech
**Lang:** *
**Roles:** cloud/finops-and-cost @1
**Link:** https://www.vantage.sh/

### Vercel
**Short:** Hosting platform for static and server-rendered apps, with immutable deploys and instant rollback.
**Kind:** tech
**Lang:** js
**Roles:** cloud/serverless-and-paas @1

### Vercel Edge
**Short:** Vercel edge runtime for routes and proxy code.
**Kind:** tech
**Lang:** js
**Roles:** cloud/serverless-and-paas @1

### Virtual WAN
**Short:** Azure's managed hub-and-spoke backbone connecting VNets, branches and VPN/ExpressRoute links through one hub.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @2

Virtual WAN is a managed hub-and-spoke backbone. You create a virtual hub per region, a Microsoft-managed network containing the gateways and a router, and attach spokes to it: virtual network connections, site-to-site VPN, point-to-site VPN, ExpressRoute circuits and network virtual appliances. Hubs in different regions are meshed over Microsoft's backbone automatically, so branch-to-branch and cross-region traffic transits it without you building peerings or running routers, and routing between attachments is controlled by hub route tables. A secured hub adds a managed firewall in the path.

Reach for it for a multi-region or branch-heavy estate, where the point is not connecting two networks but not hand-maintaining a topology. For a couple of virtual networks in one region, plain peering plus a VPN gateway is far cheaper and less machinery. The costs to model are per hub, per connection and per gigabyte processed, and the managed hub is opinionated, since you do not control its subnets or run your own routing inside it, so unusual designs fight it.

### VMware ESXi
**Short:** Broadcom VMware type 1 hypervisor that runs virtual machines on bare metal servers.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1

### VPC Peering
**Short:** Point-to-point private route between two VPCs: non-transitive, no overlapping CIDRs, traffic stays off the internet.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @3

A peering connection joins two VPCs, whether in the same account or not and the same region or not, through a request-and-accept handshake, after which you add routes on both sides pointing the other's CIDR at the connection and open security groups accordingly. Traffic stays on the provider's network throughout. Two properties dominate the design: it is non-transitive, so if A peers with B and B with C, A still cannot reach C, and the CIDRs must not overlap, which cannot be fixed afterwards without renumbering.

Reach for it when a small, stable number of VPCs need to talk, because within a region it is the cheapest option and the connection itself carries no hourly charge. It stops scaling at the point where the mesh becomes an unauditable set of connections and route tables, which is where a Transit Gateway, or Virtual WAN and Network Connectivity Center on the other clouds, takes over. Cross-region peering carries data transfer charges on both ends.

### VPC, Security Groups, NACLs
**Short:** The AWS network isolation primitives: a private virtual network plus stateful instance and stateless subnet firewalls.
**Kind:** concept
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, runtime-systems/io-networking-and-syscalls @2, security/authorization-and-policy @3

The VPC and its subnets define the address space and, through route tables, what is reachable at all, so a subnet with no route to an internet gateway is private no matter what the firewalls say. A security group attaches to a network interface and is stateful, so the reply to a permitted outbound request is allowed back automatically, and it holds allow rules only with no way to express a deny. A network ACL attaches to a subnet, is stateless so both directions need rules including the ephemeral port range for return traffic.

The working default is to do essentially everything with security groups, referencing another security group as a source rather than a CIDR so the rule follows instances as they come and go. Reserve network ACLs for a coarse subnet-wide guardrail such as blocking a hostile range, because their statelessness is the source of the classic bug where an allowed inbound request has its reply silently dropped on the way out.

### Xen
**Short:** Open source type 1 hypervisor that runs guest VMs above a privileged control domain.
**Kind:** tech
**Lang:** *
**Roles:** cloud/compute-and-gpu-capacity @1, runtime-systems/memory-processes-and-os @2

### zonal autoshift
**Short:** AWS Route 53 ARC feature that moves traffic out of an Availability Zone automatically.
**Kind:** tech
**Lang:** *
**Roles:** cloud/cloud-networking-and-dns @1, data-access/replication-ha-and-backup @2
