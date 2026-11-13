# The Diwan API server for Docker Compose (docs/03 §5). Build from the repository root:
#   docker build -f deploy/server/Dockerfile .
# deploy/docker-compose.yaml builds it for you.

# Node.js: the .nvmrc version, pinned by digest (multi-arch index).
ARG NODE_IMAGE=node:26.13.0-trixie-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072

# --- build: install the workspace, compile @diwan/server and what it imports, and cut a
# production-only copy of it with `pnpm deploy`.
FROM ${NODE_IMAGE} AS build
# pnpm: the packageManager version in package.json (12.18.0), as its standalone binary from the
# npm registry, checked against the tarball's sha512 before it is unpacked. (Node 26 no longer
# ships corepack.) To upgrade: `npm view @pnpm/exe.linux-<arch>@<version> dist.integrity`.
ARG TARGETARCH
# Single-quoted node -e so the shell does not expand $integrity / $url before Node.
# hadolint ignore=SC2016
RUN set -eu; \
  case "$TARGETARCH" in \
    arm64) arch=arm64; integrity=sha512-2dpyVBCHT+FfpuQh9i+7MXAqNWYLCvD5vYr5p6Eimxoga8USLnjbUgyj72AOrO0hjc5ri3TEFP3jiyBHjkSZpQ== ;; \
    amd64) arch=x64; integrity=sha512-OJ+X2wcraldCwj75pCIerWARQSRpdfj0eBTs/2ODyhfeW46ylOnjTIE/GKra6Mn6E72/gBmXS8igrUioa+F9fQ== ;; \
    *) echo "no pinned pnpm for $TARGETARCH" >&2; exit 1 ;; \
  esac; \
  url="https://registry.npmjs.org/@pnpm/exe.linux-$arch/-/exe.linux-$arch-12.18.0.tgz"; \
  node -e 'const [url, integrity, out] = process.argv.slice(1); \
    fetch(url).then(async (r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); \
      const body = Buffer.from(await r.arrayBuffer()); \
      const actual = "sha512-" + require("node:crypto").createHash("sha512").update(body).digest("base64"); \
      if (actual !== integrity) throw new Error(`pnpm tarball integrity ${actual} is not ${integrity}`); \
      require("node:fs").writeFileSync(out, body); })' "$url" "$integrity" /tmp/pnpm.tgz; \
  tar -xzf /tmp/pnpm.tgz -C /usr/local/bin --strip-components=1 package/pnpm; \
  rm /tmp/pnpm.tgz; \
  pnpm --version
WORKDIR /repo
ENV TURBO_TELEMETRY_DISABLED=1 CI=1
# Fetch every package the lockfile names first, so editing source does not download them again.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@diwan/server..."
RUN pnpm --filter "@diwan/server..." run build
RUN pnpm --filter @diwan/server deploy --prod /out

# --- runtime: Node.js, the server and its production dependencies, nothing else.
FROM ${NODE_IMAGE} AS runtime
# The image's own `node` user is uid 1000, the same uid as Temporal's image; a uid of our own
# keeps the secret key file readable by the server alone (deploy/secrets/secrets.sh).
RUN groupadd --system --gid 10001 diwan \
  && useradd --system --uid 10001 --gid diwan --no-create-home --home-dir /nonexistent \
     --shell /usr/sbin/nologin diwan
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=root:root /out /app
COPY --chown=root:root --chmod=0555 deploy/server/entrypoint.sh /usr/local/bin/diwan-server
# The Node image ships npm, npx and corepack; the server never runs them, so they go.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
     /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* \
     /usr/local/bin/yarn /usr/local/bin/yarnpkg
USER diwan:diwan
EXPOSE 4310
# GET /v1/health is 200 only when the database is reachable and fully migrated.
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4310/v1/health').then((r) => process.exit(r.status === 200 ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["/usr/local/bin/diwan-server"]
CMD ["serve"]
