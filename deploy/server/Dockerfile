# The Diwan API for Docker Compose: the Go node (DIW-974). Build from the repository root:
#   docker build -f deploy/server/Dockerfile .
# deploy/docker-compose.yaml builds it for you.

# Go: the .go-version, pinned by digest (multi-arch index).
ARG GO_IMAGE=golang:1.27.4-trixie@sha256:0265811751813d84b20ece57dc7af6c2f9832595c5e8dc3d138f05aca9f9bf28
# Runtime: no toolchain. The same Debian release as the builder, pinned by digest (multi-arch index).
ARG RUNTIME_IMAGE=debian:trixie-slim@sha256:a72b4433de1cf7d6bae0c4cee74d0547f58601a643b3375f070c51600d63b6b2

FROM ${GO_IMAGE} AS build
WORKDIR /src
COPY node/ ./
RUN go run ./_tools/preparetemporal && go mod download
ARG VERSION=dev
RUN CGO_ENABLED=0 go build -mod=readonly -trimpath -ldflags "-s -w -X main.version=${VERSION}" -o /out/appnode ./cmd/appnode

FROM ${RUNTIME_IMAGE} AS runtime
# uid 10001 is the owner deploy/secrets/secrets.sh gives the server's files. The name is not
# what those files are checked against; the uid is.
RUN groupadd --system --gid 10001 diwan \
  && useradd --system --uid 10001 --gid diwan --no-create-home --home-dir /nonexistent \
     --shell /usr/sbin/nologin diwan
COPY --from=build --chown=root:root --chmod=0555 /out/appnode /usr/local/bin/appnode
COPY --chown=root:root --chmod=0555 deploy/server/entrypoint.sh /usr/local/bin/diwan-server
USER diwan:diwan
EXPOSE 4310
# GET /v1/health is 200 only when the database is reachable and fully migrated.
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=3 \
  CMD ["/usr/local/bin/appnode", "healthcheck"]
ENTRYPOINT ["/usr/local/bin/diwan-server"]
CMD ["serve"]
