# Kubernetes

## Walk through what happens when you run `kubectl apply -f deployment.yaml`.

1. kubectl sends the object to the **API server**: authentication, authorization (RBAC), mutating admission webhooks, schema validation, validating webhooks.
2. The object is stored in **etcd**.
3. The **Deployment controller** (controller-manager) creates/updates a **ReplicaSet**, which creates **Pods**.
4. The **scheduler** picks a node for each pending pod (resource requests, affinity, taints/tolerations, topology spread) and binds it.
5. The **kubelet** on that node sees the pod, asks the container runtime (containerd) via CRI to pull images and start containers, sets up networking via **CNI** and volumes via **CSI**.
6. Readiness probes pass → endpoints are added to the Service (EndpointSlices) → kube-proxy/eBPF routes traffic.

Everything is a reconciliation loop: controllers continuously drive actual state toward desired state.

**Follow-up:** What happens if etcd loses quorum?

## A pod is stuck in Pending / CrashLoopBackOff / ImagePullBackOff. How do you debug each?

- **Pending:** `kubectl describe pod` → Events. Insufficient CPU/memory (requests too big, cluster autoscaler can't add nodes), unsatisfiable affinity/taints, unbound PVC (wrong StorageClass/AZ), max pods per node / IP exhaustion.
- **ImagePullBackOff:** wrong image/tag, private registry without `imagePullSecrets` or IRSA/ECR permissions, rate limits (Docker Hub), wrong architecture.
- **CrashLoopBackOff:** app starts and dies: `kubectl logs --previous`, exit code (137 OOMKilled, 1 app error), missing config/secret, failing liveness probe killing a slow-starting app (use a `startupProbe`), dependency not reachable.
- **Running but not Ready:** readiness probe failing → no traffic.

**Follow-up:** How do you debug a distroless container that has no shell? (`kubectl debug -it pod --image=busybox --target=app`)

## Requests vs limits, QoS classes and CPU throttling.

- **Requests:** what the scheduler reserves; basis for bin-packing.
- **Limits:** enforced by cgroups. Memory over limit ⇒ OOMKilled. CPU over limit ⇒ **throttled** (CFS quota), which shows up as latency, not errors.
- **QoS:** Guaranteed (requests = limits for all containers), Burstable, BestEffort; eviction order under node pressure is BestEffort → Burstable → Guaranteed.

Common practice: always set memory requests = limits (memory isn't compressible); set CPU requests from real usage and often **omit CPU limits** for latency-sensitive services to avoid throttling, while protecting nodes with requests and priority classes. Verify with `container_cpu_cfs_throttled_periods_total`.

**Follow-up:** How would you right-size requests across 100 services?

## How do Services, kube-proxy and Ingress fit together?

- **Service** gives a stable virtual IP/DNS name for a set of pods selected by labels. Types: ClusterIP (internal), NodePort, LoadBalancer (cloud LB), ExternalName; headless (`clusterIP: None`) for direct pod DNS (StatefulSets).
- **kube-proxy** (iptables/IPVS) or eBPF (Cilium) implements the VIP → pod load balancing on each node.
- **Ingress** (or the newer **Gateway API**) defines L7 rules (host/path → service), implemented by a controller (NGINX, AWS Load Balancer Controller, Traefik, Envoy-based).
- On EKS the AWS LB Controller can register pod IPs directly (target-type `ip`), skipping NodePort hops.

**Follow-up:** Why might traffic still go to a terminating pod, and how do you prevent 502s during rollouts?

## How do you achieve zero-downtime deployments on Kubernetes?

- Rolling updates with `maxUnavailable: 0`, `maxSurge: 25%` (or more).
- Correct **readiness probes** (only ready when it can serve), separate from liveness.
- Graceful shutdown: handle SIGTERM, stop accepting, drain in-flight requests; add a short `preStop` sleep so endpoints are removed from load balancers before the app exits; `terminationGracePeriodSeconds` long enough.
- **PodDisruptionBudgets** so node drains/upgrades keep minimum replicas.
- Backward-compatible DB migrations (expand → migrate → contract).
- Progressive delivery for risky changes: canary/blue-green with Argo Rollouts or Flagger, automated analysis on error rate/latency.

**Follow-up:** How do you roll back automatically if error rates rise?

## How do you upgrade an EKS cluster safely?

1. Read the release notes and deprecated API list; scan manifests/Helm charts (`kubent`, `pluto`), fix removed APIs first.
2. Check add-on compatibility: VPC CNI, CoreDNS, kube-proxy, EBS CSI, AWS LB Controller, cluster autoscaler/Karpenter, service mesh.
3. Upgrade the **control plane** one minor version at a time (Terraform/eksctl).
4. Upgrade managed add-ons.
5. Roll **node groups** (new AMI): with PDBs in place, surge new nodes and drain old ones; Karpenter drift replaces nodes automatically.
6. Validate: smoke tests, dashboards, error budgets; keep the old node group around until stable.

Practice in staging first; the control plane can't be downgraded.

**Follow-up:** How do PodDisruptionBudgets interact with node drains, and what can block a drain?

## How do you autoscale on Kubernetes?

- **HPA:** scales replicas on CPU/memory or custom/external metrics (Prometheus adapter, KEDA for queues/events). Needs sensible requests and stabilization windows to avoid flapping.
- **VPA:** recommends or sets requests; don't combine with HPA on the same CPU/memory metric.
- **Cluster Autoscaler:** adds nodes when pods are unschedulable, removes underused nodes (node groups/ASGs).
- **Karpenter:** provisions right-sized nodes directly from pending pod requirements, supports spot diversification and consolidation; usually faster and cheaper on AWS.

Scale-to-zero and event-driven workloads: KEDA.

**Follow-up:** How do you safely run stateless services on spot instances?

## How do you manage secrets in Kubernetes?

Kubernetes Secrets are only base64-encoded; protect them with **etcd encryption at rest (KMS)** and strict RBAC (who can `get secrets`, who can create pods in the namespace).

Better patterns:
- **External Secrets Operator** syncing from AWS Secrets Manager/Parameter Store or Vault.
- **Secrets Store CSI driver** mounting secrets directly.
- **Sealed Secrets/SOPS** for GitOps (encrypted in Git, decrypted in cluster).
- Workload identity (**IRSA / EKS Pod Identity**) instead of static cloud keys.
- Rotation and audit logging; avoid env vars for highly sensitive values (they leak into crash dumps and `kubectl describe`).

**Follow-up:** How does IRSA work under the hood?
