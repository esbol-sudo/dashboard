# Security

## How do you secure a Kubernetes cluster?

- **API access:** private endpoint or restricted CIDRs, SSO/OIDC, RBAC with least privilege, no shared admin kubeconfigs, audit logs.
- **Workloads:** Pod Security Standards (restricted), non-root, read-only root FS, drop all capabilities, no privileged/hostPath; enforce with admission policies (Kyverno/Gatekeeper).
- **Network:** default-deny NetworkPolicies, mTLS between services if needed (service mesh), private nodes.
- **Supply chain:** trusted registries, image scanning, signatures verified at admission.
- **Secrets:** external secret managers, KMS encryption of etcd, workload identity instead of static keys.
- **Nodes:** minimal AMIs (Bottlerocket), automatic patching, IMDSv2 with hop limit 1 so pods can't steal node credentials.
- **Runtime:** detection (Falco, GuardDuty EKS Runtime Monitoring).

**Follow-up:** Why does IMDSv2 hop limit matter for pods?

## How do you manage secrets across environments?

- Central store: AWS Secrets Manager/SSM Parameter Store or Vault; never in Git in plain text (use SOPS/Sealed Secrets if they must live in Git).
- Access by identity (IAM roles, Kubernetes service accounts), scoped per service and environment.
- **Rotation:** automatic where possible (RDS, dynamic DB credentials from Vault), short TTLs.
- Audit who read what; alert on unusual access.
- Prevent leaks: secret scanning in CI and pre-commit, masking in logs, no secrets in build args or image layers.
- Have a playbook for leaked secrets: revoke/rotate first, then investigate usage in audit logs.

**Follow-up:** A developer pushed an AWS key to a public repo. What do you do in the next 15 minutes?

## How do you handle compliance like SOC 2 or PCI DSS as a DevOps/SRE engineer?

Translate controls into automation and evidence:
- Access control: SSO, MFA, least privilege, quarterly access reviews, break-glass accounts.
- Change management: everything through PRs with review and CI; infra as code; audit trails (CloudTrail, Git history, deploy logs).
- Encryption in transit (TLS everywhere) and at rest (KMS), key management policies.
- Logging and monitoring retained for the required period; alerting on security events.
- Vulnerability management: scanning, patch SLAs by severity.
- Backups and DR tests documented.
- PCI specifically: segment the cardholder data environment, minimize scope (tokenization), strict network controls.

**Follow-up:** How do you reduce PCI scope in a payments platform?

## What's the principle of least privilege in practice?

Grant only the permissions needed for a task, for the minimum time:
- Start from deny; add specific actions and resources; use conditions (source VPC, tags, MFA).
- Separate roles per service and environment; separate read and write paths (plan vs apply in CI).
- Prefer just-in-time elevation (temporary roles, approval workflows) over standing admin.
- Use IAM Access Analyzer / last-accessed data to remove unused permissions; review regularly.
- Same idea in Kubernetes RBAC (namespaced Roles, no cluster-admin for apps) and databases (per-service users).

**Follow-up:** How do you balance least privilege with developer velocity?

## How do you protect a public-facing application?

- Edge: CDN + WAF (OWASP rules, rate-based rules, bot control), DDoS protection (AWS Shield).
- TLS everywhere with modern ciphers, HSTS, automatic certificate renewal.
- Authentication/authorization done right (OIDC, short-lived tokens), rate limiting on login and APIs.
- Input validation and parameterized queries; security headers (CSP, X-Frame-Options).
- Only the load balancer is public; everything else in private subnets.
- Dependency and image scanning, regular patching, pentests.
- Monitoring for abuse and anomalies, incident response plan.

**Follow-up:** How do rate-based WAF rules work and where can they hurt legitimate users?
