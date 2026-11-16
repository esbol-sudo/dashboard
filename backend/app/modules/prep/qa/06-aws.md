# AWS

## How does IAM evaluate whether a request is allowed?

1. Default is **deny**.
2. An explicit **Deny** anywhere wins (identity policies, resource policies, SCPs, permission boundaries, session policies).
3. Otherwise the request needs an **Allow**: from identity-based or resource-based policies, and it must also be within any **SCP** (Organizations), **permission boundary** and session policy that apply.
4. Cross-account access needs both sides: the caller's identity policy and the resource policy / role trust policy.

Best practices: roles with short-lived credentials (STS, OIDC for CI, IRSA/Pod Identity for pods), least privilege refined with Access Analyzer, conditions (`aws:SourceVpc`, `aws:PrincipalOrgID`, tags), no long-lived access keys for humans (IAM Identity Center/SSO).

**Follow-up:** How does an EKS pod get AWS credentials with IRSA?

## Design a highly available web application on AWS.

- Route53 → CloudFront (optional, static/cache) → **ALB across 3 AZs** with WAF.
- Compute in private subnets: EKS or ECS/Fargate or an Auto Scaling group, spread across AZs, health-checked and autoscaled.
- Data: **RDS/Aurora Multi-AZ** (automatic failover), read replicas for reads; ElastiCache with replication; S3 for objects.
- Stateless app tier; sessions in Redis/DB.
- Backups (PITR, snapshots, cross-region copy), tested restores.
- Observability: CloudWatch/Prometheus, alarms on SLOs.
- Multi-region only if the RTO/RPO requires it (Aurora Global, Route53 failover); it multiplies cost and complexity.

**Follow-up:** What's the difference between HA and DR, and how do RTO/RPO drive the design?

## How have you reduced AWS costs?

Structure the answer as **visibility → quick wins → structural changes**:

- Visibility: Cost Explorer, CUR + Athena, cost allocation tags, per-team showback, anomaly detection.
- Rightsizing: CPU/memory utilization (Compute Optimizer), Kubernetes requests vs usage, downsizing RDS.
- Commitments: Savings Plans / Reserved Instances for the steady baseline.
- Spot for stateless/batch workloads (Karpenter, diversified instance types).
- Storage: gp3 instead of gp2, S3 lifecycle to IA/Glacier, delete orphaned EBS volumes/snapshots/unattached EIPs.
- Network: VPC endpoints instead of NAT for S3/ECR, keep traffic in-AZ, CloudFront for egress.
- Scheduling: shut down non-prod at night/weekends.

Quantify the result ("cut spend by 25%, about $150K/year").

**Follow-up:** Why is the NAT gateway often a surprise on the bill?

## S3: consistency, security and common pitfalls.

- Strong read-after-write consistency for all operations (since 2020).
- Security: **Block Public Access** at account and bucket level, bucket policies with least privilege, `BucketOwnerEnforced` (ACLs disabled), SSE-S3 or SSE-KMS, enforce TLS (`aws:SecureTransport`), access via VPC endpoints with endpoint policies.
- Data protection: versioning, MFA delete or Object Lock for compliance, replication for DR.
- Cost/performance: lifecycle rules, Intelligent-Tiering, avoid many tiny objects, multipart uploads for big files.
- Pitfalls: public buckets, overly broad `s3:*`, KMS key policies blocking access, forgetting noncurrent versions in lifecycle rules (cost keeps growing).

**Follow-up:** How would you give another AWS account read access to a bucket encrypted with KMS?

## EKS: what does AWS manage and what do you manage?

- **AWS:** the control plane (API server, etcd) across AZs, upgrades of it when you trigger them.
- **You:** worker nodes (managed node groups/Karpenter/Fargate), AMI and node upgrades, add-ons (VPC CNI, CoreDNS, kube-proxy, EBS CSI), networking design (IP planning for VPC CNI, prefix delegation), IAM (IRSA/Pod Identity, access entries), ingress (AWS LB Controller), observability, security (Pod Security Standards, network policies), cluster upgrades every ~12–14 months.

Key EKS gotchas: pod IP exhaustion with VPC CNI (use prefix delegation or larger subnets), cross-AZ data transfer costs, and the add-on version matrix during upgrades.

**Follow-up:** How do you give developers kubectl access with least privilege?

## RDS/Aurora: how do you plan for failures and maintenance?

- Multi-AZ: synchronous standby, automatic failover in ~60–120s (Aurora faster); apps must reconnect (use the cluster endpoint, connection retries, RDS Proxy to absorb failovers and connection storms).
- Backups: automated with PITR (retention), manual snapshots before risky changes, cross-region copies.
- Maintenance windows, minor version auto-upgrades, test major upgrades with snapshots or blue/green deployments.
- Monitoring: Performance Insights, slow query log, connections, replica lag, storage autoscaling.
- Security: private subnets, SG only from app tier, IAM auth or Secrets Manager rotation, encryption at rest.

**Follow-up:** How do you do a major Postgres version upgrade with minimal downtime?

## What is the shared responsibility model?

AWS secures **the cloud** (physical data centers, hardware, hypervisor, managed service internals). You secure **what you put in the cloud**: IAM, data, encryption choices, network configuration, OS and runtime patching on EC2/EKS nodes, application security. The line moves with the service: on EC2 you patch the OS; on Lambda/Fargate/RDS AWS does more of it.

In interviews, connect it to practice: guardrails (SCPs, Config rules, GuardDuty, Security Hub), CIS benchmarks, and audit trails (CloudTrail organization trail).

**Follow-up:** Which AWS services would you enable first in a new organization for security?
