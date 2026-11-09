# The Diwan API server for Docker Compose (docs/03 §5). Build from the repository root:
#   docker build -f deploy/server/Dockerfile .
# deploy/docker-compose.yaml builds it for you.

# Node.js: the .nvmrc version, pinned by digest (multi-arch index).
ARG NODE_IMAGE=node:26.13.0-trixie-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072

# --- build: install the workspace, compile @diwan/server and what it imports, and cut a
# production-only copy of it with `pnpm deploy`.
FROM ${NODE_IMAGE} AS build
# pnpm: the packageManager version in package.json. npm checks the tarball against the
# registry's integrity hash.
RUN npm install --global --no-fund --no-audit pnpm@12.18.0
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
USER diwan:diwan
EXPOSE 4310
# GET /v1/health is 200 only when the database is reachable and fully migrated.
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4310/v1/health').then((r) => process.exit(r.status === 200 ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["/usr/local/bin/diwan-server"]
CMD ["serve"]
