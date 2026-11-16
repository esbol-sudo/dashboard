# Observability

## Metrics, logs, traces: what is each for?

- **Metrics:** cheap numeric time series for dashboards and alerting (rates, errors, latency percentiles, saturation). Answer "is something wrong and how much?"
- **Logs:** detailed discrete events for debugging a specific request or error. Structure them (JSON), include request/trace IDs, control volume and retention.
- **Traces:** follow one request across services (spans with timing), show where latency and errors happen in distributed systems. OpenTelemetry is the standard for instrumentation.

They're most useful **linked**: an alert on a metric → exemplar or dashboard → trace → logs for that trace ID.

**Follow-up:** How do you keep logging costs under control?

## What should you monitor for a web service? (RED/USE/Golden signals)

- **Four golden signals:** latency (successful vs failed separately), traffic, errors, saturation.
- **RED** for request-driven services: Rate, Errors, Duration.
- **USE** for resources (CPU, memory, disk, network): Utilization, Saturation, Errors.

Plus dependencies (DB connections, queue depth, external API errors), business signals (sign-ups, payments processed) and certificate/disk/quotas expiry. Use percentiles (p50/p95/p99) for latency, not averages.

**Follow-up:** Why are averages misleading for latency?

## How do you design alerting that people trust?

- Alert on **symptoms users feel** (SLO burn rate, error rate, latency), not on every cause (high CPU alone isn't an incident).
- Every page must be **actionable** and urgent, with a runbook link; everything else becomes a ticket or dashboard.
- Use **multi-window, multi-burn-rate** SLO alerts (e.g. fast burn 2% budget in 1h, slow burn 5% in 6h) to catch both sudden and gradual problems with few false positives.
- Deduplicate and route (Alertmanager grouping/inhibition, PagerDuty/Opsgenie), set severities.
- Review alerts regularly: delete noisy ones, track pages per shift.

**Follow-up:** What would you do if the on-call gets 30 pages a night?

## How does Prometheus work, and what are its scaling limits?

Prometheus **pulls** (scrapes) metrics from targets found via service discovery (Kubernetes SD, ServiceMonitors with the Prometheus Operator), stores them in a local TSDB, evaluates recording and alerting rules, and sends alerts to Alertmanager. Query with PromQL.

Limits and fixes:
- **High cardinality** (labels like user ID, request path with IDs) explodes memory: drop/relabel labels, avoid unbounded values.
- Single-node storage and retention: use remote write to **Thanos, Mimir, Cortex or VictoriaMetrics** for long-term, HA and global views.
- HA: run two replicas and dedupe in the query layer.
- Use recording rules for expensive dashboard queries.

**Follow-up:** Write a PromQL query for the 5xx error ratio of a service over 5 minutes.

## How do you find the cause of a latency regression?

1. Confirm and scope: which endpoints, which percentile, since when; correlate with deploys, config changes, traffic shifts, dependency incidents (annotations on dashboards help).
2. Break down by dimension: instance/pod, AZ, version (canary vs stable), customer.
3. Traces: which span grew (DB query, external call, lock wait, GC).
4. Resources: CPU throttling, GC pauses, connection pool saturation, DB slow queries/locks, network retries.
5. Mitigate first (rollback, scale, shift traffic), then root-cause.

**Follow-up:** How would you notice CPU throttling in Kubernetes?

## How do you centralize logs in Kubernetes?

- Apps log to stdout/stderr in structured JSON.
- A node agent (Fluent Bit, Vector, Promtail/Alloy) tails container logs, enriches with Kubernetes metadata and ships to a backend: **Loki** (cheap, label-indexed), Elasticsearch/OpenSearch (full-text), or CloudWatch/managed services.
- Control cost: drop debug logs in prod, sample noisy logs, short retention for verbose streams, keep labels low-cardinality in Loki.
- Correlate: include trace IDs; link from Grafana panels to logs and traces.
- Protect data: mask PII/secrets at the agent.

**Follow-up:** Loki vs Elasticsearch: what are the trade-offs?
