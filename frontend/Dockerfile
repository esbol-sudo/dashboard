# Build the SPA, then serve it with Caddy (which also reverse-proxies /api and does TLS)
# The build stage runs on the builder's native platform: dist/ is static, arch-independent
# output, and running Node under QEMU arm64 emulation crashes (SIGILL) on CI runners.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Caddy + Route53 DNS provider (ACME DNS-01 for the tailnet-only homelab domain).
# Go cross-compiles, so this also runs natively and targets TARGETOS/TARGETARCH.
FROM --platform=$BUILDPLATFORM caddy:2-builder AS caddy
ARG TARGETOS
ARG TARGETARCH
RUN GOOS=$TARGETOS GOARCH=$TARGETARCH xcaddy build \
    --with github.com/caddy-dns/route53@v1.6.2

FROM caddy:2-alpine
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=build /web/dist /srv
