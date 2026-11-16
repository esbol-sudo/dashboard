# SRE & Incidents

## Explain SLI, SLO, SLA and error budgets.

- **SLI:** a measured indicator of user experience, e.g. "share of HTTP requests that succeed in under 300 ms".
- **SLO:** the target for an SLI over a window, e.g. 99.9% over 30 days.
- **SLA:** a contractual promise to customers with penalties; set looser than the internal SLO.
- **Error budget:** 100% − SLO (0.1% ≈ 43 minutes/month). While budget remains, ship features; when it's burned, prioritize reliability (freeze risky changes, fix root causes).

This turns reliability from opinion into a shared, data-driven agreement between product and engineering.

**Follow-up:** How do you pick a good SLO for a new service?

## Walk me through how you handle a production incident.

1. **Detect & declare:** alert or report; declare early, assign roles: Incident Commander, operations/fixer, communications.
2. **Assess impact:** who's affected, since when, severity.
3. **Mitigate first:** rollback, feature flag off, failover, scale up, shed load. Restore service before finding the root cause.
4. **Communicate:** status page/stakeholder updates on a fixed cadence.
5. **Resolve & monitor:** confirm metrics are back to normal.
6. **Postmortem (blameless):** timeline, root cause and contributing factors, what went well/badly, action items with owners and due dates; track them to done.

Use a concrete story with numbers (STAR) when asked "tell me about an incident".

**Follow-up:** What makes a postmortem "blameless", and why does it matter?

## What is toil, and how do you reduce it?

Toil is manual, repetitive, automatable work that scales linearly with the service and has no enduring value (restarting stuck jobs, manual certificate renewals, ad-hoc access requests). Google's guideline: keep it under ~50% of SRE time.

Reduce it: measure it (tag tickets), automate the top items (self-service pipelines, runbook automation, operators/controllers), fix root causes instead of symptoms, improve defaults so problems don't recur, and say no to work that should be self-service.

**Follow-up:** Give an example of toil you eliminated and the impact.

## How do you plan capacity?

- Baseline: current utilization and growth trends per resource (CPU, memory, storage, connections, IPs, quotas).
- Model demand: organic growth plus known events (launches, Black Friday); load-test to find limits and bottlenecks.
- Keep headroom (e.g. survive losing one AZ at peak: N+1 across AZs).
- Automate scaling where possible (HPA/Karpenter), but plan for slow-to-scale things: databases, quotas, IP space, reserved capacity.
- Review regularly and alert on forecasted exhaustion (disk full in N days).

**Follow-up:** How do you load-test safely in production-like conditions?

## How do you make on-call sustainable?

- Healthy rotation size (6–8 people), clear handoffs, follow-the-sun if possible.
- Only actionable pages; runbooks for each alert; track pages per shift and review weekly.
- Compensate and protect recovery time after heavy nights.
- Escalation policy and a secondary on-call.
- Feed incidents back into engineering priorities so the same page doesn't happen twice.
- Practice: game days and chaos experiments so incidents aren't the first time people see failures.

**Follow-up:** How would you onboard a new engineer to on-call?

## How do you design for graceful degradation and resilience?

- **Timeouts** on every network call, **retries** with exponential backoff and jitter only for idempotent requests, retry budgets to avoid retry storms.
- **Circuit breakers** to stop hammering a failing dependency; fallbacks (cached data, reduced features).
- **Bulkheads:** isolate resources (separate pools/queues per dependency or tenant).
- **Load shedding and rate limiting** to protect the system under overload.
- Redundancy across AZs; avoid single points of failure; test failure modes with chaos engineering.
- Queues to absorb spikes and decouple producers from consumers.

**Follow-up:** Why can retries make an outage worse?

## How do you approach a "the site is slow" report with no details?

Clarify scope fast: everyone or some users, which pages/regions, since when. Then check dashboards (golden signals), recent changes (deploys, config, feature flags, infra), dependency status (DB, cache, third parties), and saturation (CPU, connections, queues). Compare against the last known good time. Communicate status while investigating; mitigate by rollback or scaling if the cause is clear; follow up with an SLO-based alert if it wasn't detected automatically.

**Follow-up:** How would you have detected this before a user reported it?
