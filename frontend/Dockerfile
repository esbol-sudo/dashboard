# Build the SPA, then serve it with Caddy (which also reverse-proxies /api and does TLS)
# The build stage runs on the builder's native platform: dist/ is static, arch-independent
# output, and running Node under QEMU arm64 emulation crashes (SIGILL) on CI runners.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM caddy:2-alpine
COPY --from=build /web/dist /srv
