# Terraform & IaC

## How does Terraform state work and how do you manage it in a team?

State maps resources in code to real objects (IDs, attributes) and lets Terraform compute diffs. In a team:

- **Remote backend** (S3 with native locking `use_lockfile`, or S3 + DynamoDB in older setups, Terraform Cloud, GCS) so everyone uses one state and runs are **locked**.
- Encrypt state and restrict access: it contains secrets (passwords, keys) in plain text.
- Enable bucket versioning to recover from a bad write.
- **Split state** by blast radius and lifecycle: network, cluster, apps, per environment. Smaller states = faster plans, fewer people blocked, smaller mistakes.
- Share outputs via `terraform_remote_state` or, better, data sources / SSM parameters to avoid tight coupling.

**Follow-up:** Someone's apply crashed and left a lock. What do you do? (`terraform force-unlock` only after confirming nobody is running.)

## How do you handle drift and resources created outside Terraform?

- Detect drift: scheduled `terraform plan -detailed-exitcode` in CI (exit code 2 = changes) with alerts.
- Decide: revert by applying code, or update code to match reality.
- Adopt existing resources with **`import` blocks** (Terraform 1.5+) or `terraform import`, then write matching config (`terraform plan -generate-config-out`).
- Remove from management without destroying: `removed` block / `terraform state rm`.
- Rename/refactor without recreation: **`moved` blocks**.
- Prevent drift: least-privilege console access, SCPs, everything through pipelines.

**Follow-up:** When is `ignore_changes` legitimate?

## How do you structure Terraform for multiple environments?

Common approaches:
- **Directory per environment** (`envs/dev`, `envs/prod`) calling shared modules with different variables; separate state per env. Explicit and easy to reason about.
- **Workspaces:** one config, multiple states; convenient but easy to apply to the wrong one and hard to vary structure between envs.
- **Terragrunt** to keep backend/provider config DRY and orchestrate dependencies across many stacks.

Principles: versioned reusable modules (pinned by tag), environments differ only in inputs, prod changes go through the same pipeline after dev/staging, separate AWS accounts per environment.

**Follow-up:** How do you promote a module change from dev to prod safely?

## What makes a good Terraform module?

- A clear single purpose (e.g. "EKS cluster", "service with ALB"), not a wrapper around every resource.
- Minimal, well-documented inputs with types, defaults and `validation` blocks; useful outputs.
- No provider configuration inside (passed from the root); `required_providers` with version constraints.
- Opinionated secure defaults (encryption on, public access off).
- Avoid `count` for things identified by name: use `for_each` with stable keys to prevent reordering recreations.
- Versioned releases, a changelog, examples, and tests (`terraform test`, Terratest), plus `tflint`/`checkov` in CI.

**Follow-up:** `count` vs `for_each`: what goes wrong when you remove the middle element of a list?

## Describe your Terraform CI/CD workflow.

1. On pull request: `fmt -check`, `validate`, `tflint`, security scan (checkov/tfsec/Trivy), then `plan` per affected stack, posting the plan to the PR (Atlantis or a CI job).
2. Review the plan, not just the code. Watch for `destroy`/`replace` (`-/+`).
3. On merge (or `atlantis apply` after approval): apply the **saved plan** with OIDC-assumed short-lived credentials, never long-lived keys.
4. Separate roles: read-only for plan, write for apply; prod applies need approval.
5. Policy as code (OPA/Sentinel) for guardrails: no public S3, required tags, allowed instance types.

**Follow-up:** Why apply the saved plan file instead of running `apply` again?

## Terraform vs CloudFormation vs Pulumi vs Ansible?

- **Terraform/OpenTofu:** declarative, multi-cloud, huge provider ecosystem, explicit state you manage.
- **CloudFormation:** AWS-native, state managed by AWS, deep integration (StackSets, rollbacks), but AWS-only and slower to support new features at times.
- **Pulumi/CDK:** infrastructure in general-purpose languages (loops, tests, abstractions); CDK synthesizes CloudFormation.
- **Ansible:** procedural configuration management (packages, files on servers), agentless over SSH; complements IaC rather than replacing it.

Pick based on team skills, cloud footprint and existing tooling; avoid two tools managing the same resource.

**Follow-up:** When would you still use Ansible in a Kubernetes-based environment?

## A `terraform apply` wants to replace a production database. What do you do?

Stop. Read why: the plan shows `# forces replacement` next to the attribute. Typical causes: a changed immutable attribute (engine, identifier, subnet group, storage encryption), a resource rename without a `moved` block, provider upgrade changing defaults, or `count` index shifts.

Options: revert the change, add a `moved` block, use `ignore_changes` for attributes changed outside Terraform, or plan a real migration (snapshot → restore → cut over). Protect critical resources with `lifecycle { prevent_destroy = true }` and `deletion_protection = true` on RDS.

**Follow-up:** How do you rename a resource or move it into a module without recreating it?
