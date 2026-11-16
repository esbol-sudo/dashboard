# Docker & Containers

## What is a container, technically?

A normal Linux process isolated with kernel features, not a VM:
- **Namespaces** give it its own view: PID, network, mount, UTS (hostname), IPC, user, cgroup.
- **cgroups** limit and account resources (CPU, memory, I/O, PIDs).
- **Union/overlay filesystem** stacks read-only image layers plus a writable layer.
- Security layers: seccomp (syscall filter), capabilities, AppArmor/SELinux, optionally user namespaces (rootless).

All containers share the host kernel, so isolation is weaker than VMs; gVisor, Kata and Firecracker add stronger boundaries for untrusted workloads.

**Follow-up:** Why can't you run a Windows container on a Linux host?

## How do you make Docker images small, fast to build and secure?

- **Multi-stage builds:** compile in a builder stage, copy only artifacts into a slim runtime (distroless, alpine, `-slim`).
- **Layer ordering for cache:** copy dependency manifests and install first, copy source last; use BuildKit cache mounts (`--mount=type=cache`).
- `.dockerignore` to keep `.git`, `node_modules` and secrets out of the context.
- Pin base images by digest, rebuild regularly for patches, scan with Trivy/Grype.
- Run as a non-root `USER`, read-only root filesystem where possible, no shell in distroless.
- Never bake secrets into layers (they stay in history); use BuildKit `--secret` at build time.
- One process per container, `HEALTHCHECK`, exec-form `CMD` so signals reach the app.

**Follow-up:** How does build cache work in CI where runners are ephemeral?

## CMD vs ENTRYPOINT, and why does shell form break graceful shutdown?

`ENTRYPOINT` is the executable; `CMD` provides default arguments (or the command if no entrypoint). Arguments to `docker run` replace `CMD`.

Shell form (`CMD npm start`) runs `/bin/sh -c "npm start"`: the shell becomes PID 1 and **doesn't forward SIGTERM**, so the app is SIGKILLed after the timeout (lost requests, unflushed data). Use exec form (`CMD ["node", "server.js"]`), `exec "$@"` in entrypoint scripts, or an init (`tini`) that forwards signals and reaps zombies.

**Follow-up:** What happens step by step when Kubernetes terminates a pod?

## Explain Docker networking modes.

- **bridge** (default): containers on a private bridge (`docker0`) with NAT; `-p 8080:80` publishes via iptables DNAT. User-defined bridges add DNS by container name.
- **host:** shares the host network namespace; no NAT overhead, but port conflicts and less isolation.
- **none:** loopback only.
- **overlay:** multi-host (Swarm); **macvlan/ipvlan:** container gets its own L2/L3 address on the physical network.

Gotcha: published ports bypass host firewalls like UFW because Docker writes its own iptables rules; bind to a specific IP (`-p 127.0.0.1:8080:80`) when the port shouldn't be public.

**Follow-up:** How do containers in docker-compose find each other?

## How do you persist data, and what are the trade-offs?

- **Named volumes:** managed by Docker, best for databases; portable between containers.
- **Bind mounts:** host path into the container; great for config and dev, but ties you to host layout and UID/GID permissions.
- **tmpfs:** in-memory, for secrets or scratch data.

For databases: put data on a volume, back it up with the database's own tools (`pg_dump`, snapshots of a consistent state), not by copying live files. Writable container layers are lost on recreate and slow (overlay copy-on-write).

**Follow-up:** How would you migrate a Postgres volume to a new host with minimal downtime?

## How do you debug a container that keeps restarting?

1. `docker ps -a` / `docker inspect` → `State.ExitCode`, `OOMKilled`, restart count.
2. `docker logs --tail 100 <c>` (and `--previous` equivalent in Kubernetes).
3. Exit code: 137 = SIGKILL (often OOM), 143 = SIGTERM, 1/2 = app error, 126/127 = not executable / not found (bad entrypoint, wrong architecture).
4. Override the entrypoint to get a shell: `docker run -it --entrypoint sh image`.
5. Check env/config and dependencies (DB not ready → add retries or health-based `depends_on`).
6. `exec format error` ⇒ built for the wrong CPU architecture (arm64 vs amd64).

**Follow-up:** How do you build multi-architecture images?

## Container image supply chain: how do you trust what you run?

- Build in CI from a reviewed Dockerfile; no manual pushes.
- Scan images (Trivy, Snyk, ECR scanning) and fail builds on critical CVEs with a fix available.
- Generate an **SBOM** (Syft) and sign images (Cosign/Sigstore); verify signatures at admission (Kyverno, Connaisseur, Gatekeeper).
- Pull from a private registry, pin by digest, restrict allowed registries by policy.
- Minimal bases reduce CVE noise; rebuild on base image updates (Renovate/Dependabot).

**Follow-up:** How do you handle a critical CVE in a base image across 50 services?
