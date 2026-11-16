# CI/CD & GitOps

## Design a CI/CD pipeline for a microservice deployed to Kubernetes.

**CI (per PR):** lint + unit tests → build image once (BuildKit cache) → scan (Trivy, SAST, dependency audit) → push to registry tagged with the commit SHA → integration tests in an ephemeral environment.

**CD:** promote the **same immutable image** through environments; never rebuild per environment.
- GitOps: CI updates the image tag in a config repo (or Argo CD Image Updater); Argo CD/Flux syncs the cluster.
- Progressive delivery in prod: canary with automated analysis (error rate, latency) via Argo Rollouts/Flagger; automatic rollback.
- Gates: required reviews, protected branches, environment approvals for prod.

Measure with DORA metrics: deployment frequency, lead time, change failure rate, MTTR.

**Follow-up:** How do you handle database migrations in this pipeline?

## What is GitOps and what problems does it solve?

Git is the source of truth for desired state; an agent in the cluster (Argo CD, Flux) **pulls** and continuously reconciles, reporting drift.

Benefits: audit trail and review for every change, easy rollback (`git revert`), drift detection/self-healing, no cluster credentials in CI (pull model), consistent multi-cluster management (ApplicationSets).

Challenges: secrets (use External Secrets/SOPS), ordering (sync waves, hooks), repo structure (app repo vs config repo, Helm/Kustomize overlays per environment), and avoiding manual `kubectl` changes that the controller then reverts.

**Follow-up:** How do you structure repos and Argo CD applications for 30 services and 3 environments?

## How do you make CI fast?

- Cache dependencies and Docker layers (registry cache, BuildKit `--cache-from`), reuse build outputs between jobs.
- Run jobs in parallel; split tests by timing; only build/test what changed (path filters, monorepo tools like Nx/Turborepo/Bazel).
- Right-size and keep runners warm (self-hosted autoscaling runners, e.g. Actions Runner Controller on Kubernetes).
- Fail fast: lint and unit tests first.
- Keep images small; avoid network-heavy steps on every run.
- Track pipeline duration as a metric and set a budget (e.g. PR feedback < 10 min).

**Follow-up:** What are the security risks of self-hosted runners?

## How do you secure a CI/CD pipeline?

- **No long-lived cloud credentials:** use OIDC federation (GitHub Actions → AWS role with conditions on repo/branch/environment).
- Least privilege per job; separate plan/build roles from deploy roles; environment protection rules for prod.
- Pin third-party actions by **commit SHA**; review them; restrict which actions are allowed.
- Don't run untrusted PR code with secrets (`pull_request_target` pitfalls); isolate forks.
- Secret scanning (gitleaks/GitHub push protection), dependency and image scanning, SBOM + signing (cosign), provenance (SLSA).
- Ephemeral runners; protect the default branch; require reviews and status checks.

**Follow-up:** How does GitHub OIDC to AWS work, and what goes in the trust policy?

## Deployment strategies: rolling, blue/green, canary, feature flags.

- **Rolling:** replace instances gradually; cheap, default in Kubernetes; mixed versions run at once.
- **Blue/green:** run the full new version alongside, switch traffic at once; instant rollback, double capacity during the switch, careful with DB schema.
- **Canary:** send a small share of traffic (1% → 10% → 50%) to the new version and compare metrics; catches problems with limited blast radius; needs good observability and traffic splitting (ingress, service mesh, ALB weighted target groups).
- **Feature flags:** decouple deploy from release; dark launches, per-user rollout, kill switches.

**Follow-up:** Which metrics would you use to automatically fail a canary?

## How do you handle database schema changes with continuous deployment?

Use **expand/contract** (parallel change) so every deploy is backward compatible:
1. Expand: add new columns/tables (nullable, defaults), deploy code that writes both / reads new with fallback.
2. Migrate/backfill data in batches.
3. Switch reads to the new structure.
4. Contract: remove old columns in a later release.

Run migrations as a separate step (job/init container with a lock) before the app rollout; avoid long locks (create indexes concurrently in Postgres); always have a tested backup and a forward-fix plan, since schema rollbacks are risky.

**Follow-up:** How would you rename a column on a busy table with zero downtime?

## How do you manage Helm charts across many services?

- A shared **library/base chart** with sane defaults (probes, resources, PDB, HPA, security context, service monitor), consumed by each service with small values files.
- Values per environment (`values-dev.yaml`, `values-prod.yaml`), secrets via External Secrets, not in values.
- Version and publish charts (OCI registry), pin versions in GitOps repos, upgrade with Renovate.
- Validate in CI: `helm lint`, `helm template | kubeconform`, policy checks (Kyverno/Conftest).
- Prefer Kustomize for simple overlays; Helm when you need packaging and parameterization.

**Follow-up:** Helm vs Kustomize: when would you pick each?
