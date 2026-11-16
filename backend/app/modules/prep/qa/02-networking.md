# Networking

## What happens when you open https://example.com in a browser?

1. **DNS:** browser cache → OS resolver (`/etc/hosts`, stub resolver) → recursive resolver → root → `.com` TLD → authoritative server returns A/AAAA (possibly via CNAME).
2. **TCP:** 3-way handshake (SYN, SYN-ACK, ACK) to port 443 (or QUIC/UDP for HTTP/3).
3. **TLS 1.3:** ClientHello with SNI and key share → ServerHello + certificate → client validates the chain against trusted CAs and hostname → keys derived, 1 RTT (0-RTT on resumption).
4. **HTTP:** request with headers/cookies; often hits a CDN or load balancer first, which terminates TLS and forwards to the backend.
5. Response is parsed, more requests for assets, caching per `Cache-Control`.

In an interview, go deep where the role cares: DNS and LBs for SRE, TLS for security.

**Follow-up:** Where would you look if this is slow, and with which tools?

## Explain the OSI/TCP-IP layers and where load balancers operate.

- L2 data link (MAC, switches, ARP), L3 network (IP, routing), L4 transport (TCP/UDP ports), L7 application (HTTP, gRPC, DNS).
- **L4 load balancer** (AWS NLB, kube-proxy/IPVS): routes by IP:port, very fast, preserves client IP, no knowledge of HTTP; TLS passthrough possible.
- **L7 load balancer** (ALB, NGINX, Envoy, ingress controllers): terminates HTTP(S), routes by host/path/header, retries, sticky sessions, WAF, gRPC-aware.

Choose L4 for raw throughput, non-HTTP protocols or end-to-end TLS; L7 for routing rules, observability and HTTP features.

**Follow-up:** How does the backend see the real client IP behind an L7 proxy?

## How do you troubleshoot "can't connect to service X"?

Work up the stack and test from the **same place** the client runs (pod, node, VPC):

1. DNS: `dig X` / `nslookup`, check search domains in containers.
2. Routing: `ip route`, `traceroute`/`mtr`; in AWS: route tables, NAT gateway, peering/TGW.
3. Port reachability: `nc -vz host port`, `curl -v`. Timeout ⇒ dropped (security group, NACL, firewall); "connection refused" ⇒ reached host but nothing listening.
4. On the server: `ss -tlnp` (listening on 0.0.0.0 or only 127.0.0.1?), host firewall, app logs.
5. TLS: `openssl s_client -connect host:443 -servername host` (cert, chain, SNI).
6. Kubernetes: Service selector matches pod labels? `kubectl get endpoints`, NetworkPolicies.

**Follow-up:** What does a timeout vs. "connection refused" tell you?

## How does DNS work, and which record types should you know?

Recursive resolvers walk the hierarchy and cache results for the **TTL**. Records: `A`/`AAAA` (address), `CNAME` (alias, not allowed at zone apex), `ALIAS/ANAME` (provider-specific apex alias, e.g. Route53 alias), `MX`, `TXT` (SPF, DKIM, ACME challenges, verification), `NS`, `SOA`, `SRV`, `CAA` (which CAs may issue certificates), `PTR` (reverse).

Operational points: lower TTLs before a migration; negative caching (NXDOMAIN cached per SOA minimum); split-horizon DNS for internal names; in Kubernetes, CoreDNS plus `ndots:5` causes extra lookups for external names (use FQDN with trailing dot or tune ndots).

**Follow-up:** Why does a DNS change "take time to propagate"?

## Explain TCP vs UDP, and TIME_WAIT.

- **TCP:** connection-oriented, reliable, ordered, flow and congestion control; costs a handshake and head-of-line blocking.
- **UDP:** connectionless, no delivery guarantees, low overhead; used by DNS, video, QUIC (which rebuilds reliability in user space).

**TIME_WAIT:** the side that closes first keeps the socket ~2×MSL (60s on Linux) so late packets aren't misread by a new connection. Lots of short outbound connections (e.g. a proxy without keep-alive) can exhaust ephemeral ports. Fix with connection reuse/keep-alive and pooling; `net.ipv4.tcp_tw_reuse=1` helps on the client side; widen `ip_local_port_range`.

**Follow-up:** How would you detect ephemeral port exhaustion?

## How do you design networking for a production VPC on AWS?

- Plan non-overlapping CIDRs up front (future peering/TGW, on-prem, EKS pod IPs).
- 3 AZs; per AZ a public subnet (ALB/NLB, NAT gateway) and private subnets (apps, EKS nodes), plus isolated subnets for databases.
- NAT gateway per AZ for HA (cost trade-off), or VPC endpoints for S3/DynamoDB (gateway, free) and ECR/STS/CloudWatch (interface) to cut NAT traffic.
- Security groups as the main control (stateful, reference other SGs), NACLs only for coarse rules.
- Flow logs to S3, Route53 private zones, TGW for multi-VPC.

**Follow-up:** How do you size subnets for EKS when every pod gets a VPC IP?

## What is a CDN and when does caching go wrong?

A CDN serves content from edge locations close to users, absorbing load and DDoS. Behaviour is driven by `Cache-Control`, `ETag`/`Last-Modified` and the **cache key** (path, query, selected headers/cookies).

Common failures:
- Caching personalized responses because the cache key ignores cookies/auth (data leak).
- Stale assets after deploys: fix with content-hashed filenames and long `max-age` + `immutable`, short TTL for HTML.
- Low hit ratio because of unnecessary query params or `Vary` headers in the key.
- Purges that are slow or forgotten.

**Follow-up:** How would you roll out a new frontend version safely behind a CDN?
