# System Design for DevOps/SRE

## How do you approach an infrastructure system design interview?

1. **Clarify requirements:** functional scope, scale (RPS, data size, growth), latency targets, availability (SLO), RTO/RPO, compliance, budget.
2. **High-level design:** clients → edge (DNS, CDN, WAF) → load balancing → compute → data stores → async processing.
3. **Deep dive** where the interviewer cares: scaling, data consistency, failure modes, deployment, observability, security.
4. **Trade-offs out loud:** managed vs self-hosted, cost vs resilience, consistency vs availability.
5. **Operations:** how it's deployed, monitored, upgraded, backed up and recovered.

Draw it, state assumptions with numbers, and check in with the interviewer as you go.

**Follow-up:** How do you estimate capacity from "10 million users"?

## Design a multi-tenant Kubernetes platform for 50 product teams.

- **Tenancy model:** namespace per team/environment (soft multi-tenancy) with RBAC, ResourceQuotas, LimitRanges, NetworkPolicies; separate clusters for hard isolation (PCI, noisy workloads, prod vs non-prod).
- **Golden paths:** templates for new services (repo, CI, Helm chart, dashboards, alerts), a developer portal (Backstage).
- **GitOps** with Argo CD ApplicationSets; teams own app configs, platform team owns cluster add-ons.
- **Policies:** Kyverno/Gatekeeper for security and standards; cost allocation by labels (Kubecost/OpenCost).
- **Shared services:** ingress, cert-manager, external-dns, external-secrets, observability stack, autoscaling (Karpenter).
- **Upgrades** as a routine (quarterly), with conformance tests and staged rollout across clusters.

**Follow-up:** How do you prevent one team from starving others of resources?

## Design a CI/CD system for 200 engineers in a monorepo.

- Change detection: build/test only affected targets (Bazel/Nx/Turborepo, path filters).
- Autoscaling ephemeral runners on Kubernetes or spot instances, with strong caching (remote build cache, registry cache, dependency proxies).
- Merge queue to keep main green with high merge volume.
- Artifact registry, immutable versioned artifacts, provenance and signing.
- Deploy via GitOps with progressive delivery; per-service ownership and on-call.
- Observability of the pipeline itself: queue time, duration, flakiness; quarantine flaky tests.

**Follow-up:** How do you deal with flaky tests at that scale?

## Design a logging/metrics platform for many clusters.

- Collection: OpenTelemetry Collector/Fluent Bit per node, Prometheus or Alloy agents per cluster.
- Transport with buffering (Kafka or the agents' own queues) to survive backend outages.
- Storage: metrics in Mimir/Thanos/VictoriaMetrics (object storage backed), logs in Loki or OpenSearch, traces in Tempo/Jaeger.
- Multi-tenancy by team/cluster labels, quotas to prevent one tenant from flooding.
- Retention tiers: hot short-term, cheap long-term in object storage.
- Grafana for unified querying; SLO tooling on top.
- Cost controls: cardinality limits, sampling, drop rules.

**Follow-up:** How do you stop a single service with a cardinality explosion from taking down the metrics backend?

## How would you migrate a monolith from VMs to Kubernetes?

1. Assess: dependencies, state (sessions, local files), config, traffic patterns.
2. Make it container-friendly: 12-factor config via env, logs to stdout, health endpoints, graceful shutdown, externalize state (sessions to Redis, files to S3).
3. Containerize and run in staging; load-test.
4. Infra: cluster, ingress, secrets, observability, CI/CD to the new platform.
5. Cut over gradually: weighted DNS/LB traffic shifting (1% → 100%) with rollback to VMs available.
6. Decommission VMs after a stable period; then iterate (split services only where it pays off).

**Follow-up:** What's your rollback plan if the cutover goes wrong halfway?

## Design disaster recovery for a payments platform.

- Define RTO/RPO per component with the business (payments: RPO near zero, RTO minutes).
- Data: synchronous Multi-AZ, asynchronous cross-region replication (Aurora Global, S3 CRR), PITR backups in a separate account (protection from compromise/ransomware), immutable backups (Object Lock).
- Infrastructure as code so a region can be rebuilt; pre-provisioned warm standby (pilot light or warm) depending on RTO.
- Traffic failover: Route53 health checks/ARC, documented runbooks, idempotent payment processing to avoid double charges on retries.
- **Test it:** regular DR drills and restore tests; untested backups don't count.

**Follow-up:** Pilot light vs warm standby vs active-active: costs and trade-offs?
