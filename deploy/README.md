# Diwan on your server (Docker Compose)

Upgrading an existing installation? Rename the `DIWAN_` prefix to `APP_` in your deployment environment and `deploy/.env`. Keep the values, project name and volume names to reuse your database and backups. Then run `docker compose up --build -d --wait` from `deploy/`. This upgrade requires `--build` because the previous server image expects the old variable names.

The control plane for a homelab or VPS: Postgres, Temporal and the Diwan API server, with
nightly backups. It is the "On my server" choice of first run ([docs/17 A2](../docs/17-first-run-and-project-lifecycle.md)).
Architecture: [docs/03 §5](../docs/03-architecture.md#5-deployment-personal). Security: [docs/14](../docs/14-security-and-privacy.md).

| Service | Image | What it does |
|---|---|---|
| `secrets` | postgres 18.6 | One-shot: rejects obsolete Compose settings, then makes missing secrets with per-service file ownership |
| `postgres` | postgres 18.6 | Databases `diwan`, `temporal`, `temporal_visibility`; roles `diwan` and `temporal` (no superuser, no CREATEDB) |
| `db-access` | postgres 18.6 | One-shot: gives the roles back CONNECT if a killed restore left it revoked |
| `temporal-schema` | temporalio/admin-tools 1.32.2 | One-shot: creates or upgrades Temporal's two schemas |
| `temporal` | temporalio/server 1.32.2 | Temporal with Postgres persistence (not the dev server) |
| `temporal-namespace` | temporalio/admin-tools 1.32.2 | One-shot: namespace `default`, 30-day history retention |
| `server` | built from this repo (`server/Dockerfile`) | The Diwan API; migrates the database before it listens |
| `backup` | postgres 18.6 | Nightly `pg_dump` of the three databases |
| `temporal-ui` | temporalio/ui 2.58.1 | Optional (`--profile ui`), loopback only |

Every image is pinned by version and digest. The long-running services have a read-only root
filesystem, no Linux capabilities and `no-new-privileges`; the server runs as its own user
(uid 10001), Postgres as `postgres`. Postgres and Temporal sit on an internal network with no
route out and no published port. Only the API is published, on `127.0.0.1:4310`.

## 1. Start

Needs Docker Engine with Compose v2 and a checkout of this repository on the server.

```sh
cd deploy
docker compose up -d --wait
```

That is the one command: on the first run it makes the secrets, initialises Postgres, sets up
Temporal, builds the server image, applies the migrations and takes the first backup set.
`--wait` returns when every service is healthy. Run it again after `git pull` to upgrade (add
`--build` to rebuild the server).

Settings are optional and go in `deploy/.env` (Compose reads it); the "deploy" section of
[`.env.example`](../.env.example) lists them, and the server's own `APP_*` variables
(`APP_ALLOWED_HOSTS`, `APP_RP_ID`, …) pass through. Secrets never go there.

Check it: `curl http://127.0.0.1:4310/v1/health` answers `{"status":"ok","database":"up",…}`.

## 2. Reach it over Tailscale

Diwan is never exposed to the internet ([ADR-0006](../docs/adr/0006-single-user-tailscale.md), [ADR-0014](../docs/adr/0014-owner-account-and-device-sessions.md)).
Clients and runners accept https anywhere, and plain http only to loopback or to a node the
local Tailscale (in TUN mode) lists as a peer ([docs/14 §3c](../docs/14-security-and-privacy.md#3c-runner-credentials), [ADR-0015](../docs/adr/0015-runner-identity-and-channel.md)).
Choose one:

**A. `tailscale serve` (recommended: https with a real certificate).** Keep the default
loopback port and let Tailscale terminate TLS for the tailnet only. HTTPS certificates must be
on for the tailnet (admin console → DNS → HTTPS Certificates).

```sh
tailscale serve --bg --https=443 http://127.0.0.1:4310
tailscale serve status          # shows https://<machine>.<tailnet>.ts.net
```

Then in `deploy/.env`, so the server accepts that `Host`:

```sh
APP_ALLOWED_HOSTS=<machine>.<tailnet>.ts.net
```

and `docker compose up -d --wait`. The server URL is `https://<machine>.<tailnet>.ts.net`.
Turn it off with `tailscale serve --https=443 off`. Do not use `tailscale funnel`: that
publishes to the internet.

**B. Publish on the tailnet address (plain http, encrypted by WireGuard).**

```sh
APP_PUBLISH_ADDRESS=100.x.y.z        # tailscale ip -4
APP_ALLOWED_HOSTS=100.x.y.z,<machine>.<tailnet>.ts.net
```

The server URL is `http://100.x.y.z:4310` (or the MagicDNS name: clients replace it with the
verified address, so the IP must be in `APP_ALLOWED_HOSTS`).

Docker binds that address when the container starts, so Tailscale must be up before Docker,
including after a reboot. On systemd, order Docker after tailscaled with a drop-in:

```sh
sudo mkdir -p /etc/systemd/system/docker.service.d
printf '[Unit]\nAfter=tailscaled.service\nWants=tailscaled.service\n' |
  sudo tee /etc/systemd/system/docker.service.d/after-tailscale.conf
sudo systemctl daemon-reload
```

Even so, tailscaled can get its address a moment after it starts, so option A is the safer one.

Never publish beyond the tailnet. The `secrets` step refuses any `APP_PUBLISH_ADDRESS` that
is not loopback (`127.0.0.0/8`, `::1`) or a Tailscale address (`100.64.0.0/10`,
`fd7a:115c:a1e0::/48`), so `up` fails on `0.0.0.0`, `::`, a LAN or a public address, unless you
also set `APP_PUBLISH_ALL_INTERFACES=yes`. Only do that behind a firewall that admits nothing
but the tailnet.

Passkeys use `APP_RP_ID` and `APP_RP_ORIGINS`, not the server URL: use the same RP ID as on
the Mac ([ADR-0014 › RP ID](../docs/adr/0014-owner-account-and-device-sessions.md#rp-id)).

## 3. Create the owner from the desktop app

1. In the desktop app's first run, choose **On my server** and enter the server URL from §2.
   The app checks the URL, that a Diwan server answers and is ready, then offers *Create
   owner* or *Sign in*.
2. Creating the owner needs the setup code the server printed on stderr:

   ```sh
   docker compose logs server | grep "setup code"
   ```

   It is valid for 60 minutes and once. `docker compose restart server` prints a new one.

## 4. Backups

The `backup` service writes one *nightly* set a night at `APP_BACKUP_AT` (default `02:30`)
in `APP_BACKUP_TZ` (default `UTC`). On a night when the clocks go forward past that time
(02:30 in most US and EU zones), it runs at the first minute after the change; when a time
happens twice, it runs at the first. At start it takes a catch-up set when there is no nightly
set yet, the newest is older than `APP_BACKUP_MAX_AGE_HOURS` (default 26), or a night was missed while the stack was down, so
`up --wait` turns healthy after downtime too. A set is a folder named by its UTC
time holding `diwan.dump`, `temporal.dump`, `temporal_visibility.dump` (`pg_dump -Fc`, each read
back with `pg_restore --list`), `SHA256SUMS` and `MANIFEST`; it appears only when complete.
The newest `APP_BACKUP_KEEP` (default 14) nightly sets are kept. Labelled sets (`manual` from
`diwan-backup now`, `pre-restore`, …) are kept apart, the newest `APP_BACKUP_KEEP_LABELLED`
(default 14), so taking sets by hand never pushes out the nightly history. The health check
fails when the newest nightly set is older than `APP_BACKUP_MAX_AGE_HOURS`. A failed set is tried
again after `APP_BACKUP_RETRY_SECONDS` (default 3600, one hour). The service starts once Postgres
and Temporal's setup are done, not after the server, so backups go on while the server is
unhealthy.

Each dump is a consistent snapshot of its own database. The three are taken one after another,
so a set taken while the server and Temporal run is consistent per database, not across them.
For one snapshot across all three (before an upgrade or a move), stop the writers first:
`docker compose stop server temporal`, `diwan-backup now`, `docker compose up -d --wait`.

```sh
docker compose exec backup diwan-backup list          # newest first
docker compose exec backup diwan-backup now           # a set now, labelled manual
docker compose exec backup diwan-backup sums <set>    # the set's sums value (below)
docker compose exec -T backup diwan-backup export <set> > <set>.tar
```

Sets live in the `backups` volume. To have your backup tool collect them, set
`APP_BACKUP_DIR` to a host folder (absolute path); it is made private to the container's
`postgres` user (uid 999).

**Keep the server secret key apart.** It is not in any set, on purpose: TOTP secrets and
code-host tokens are encrypted with it, and recovery codes are keyed with it, so a set alone
reveals none of them. Without it a restored server cannot check recovery codes or two-step
codes. Copy it once to your password manager:

```sh
docker compose run --rm --no-deps -T --entrypoint cat secrets /secrets/diwan-secret-key
```

**Checksums.** `SHA256SUMS` sits inside the set, so it only shows that a set is not corrupt:
anyone who can change a set can change its `SHA256SUMS` too. To catch tampering, keep each
set's *sums value* (logged as `sums …` when the set is written, or `diwan-backup sums <set>`)
somewhere the backup target cannot write, and give it to the restore with `--expect-sha256`.

## 5. Restore

On the same stack or a fresh one (a new server, or after losing the volumes):

1. **Fresh stack only:** put the old secret key in place *before* the first start:

   ```sh
   docker compose run --rm -T secrets import-secret-key < diwan-secret-key
   docker compose up -d --wait
   ```

   It refuses to replace a different key that is already there.
2. Stop the writers: `docker compose stop server temporal`.
3. Restore a set from the list, or a tar from another host on stdin:

   ```sh
   docker compose exec backup diwan-restore --expect-sha256 <sums> <set>
   docker compose exec -T backup diwan-restore --expect-sha256 <sums> - < <set>.tar
   ```

   It holds the backup lock throughout (no nightly set is taken mid-restore), checks every
   dump, closes the databases to their roles (`REVOKE CONNECT`, so no writer can connect between
   its check and the drop), refuses while anything is still connected, saves the current
   databases as a `…-pre-restore` set, then drops and re-creates each database and loads it.
   Each dump is loaded by `pg_restore` connected as that database's own role (`diwan` or
   `temporal`), never as the superuser, so SQL in a crafted dump has that role's rights only.
4. `docker compose up -d --wait`. Devices sign in again with their existing credentials.

If a restore is interrupted, nothing is replaced unless it got past the drop; Ctrl-C, a closed
terminal or TERM open the databases again at once. Only a kill (`docker compose stop` or
`restart backup` mid-restore) can leave them closed to their roles: the next
`docker compose up -d --wait` repairs that in its `db-access` step (`docker compose logs
db-access` says what it reopened). Then run the restore again.

The integration test (`apps/desktop/src/server-connection/compose.integration.test.ts`) runs
this whole procedure: dump, fresh stack, key import, restore, then compares exact row counts in
every table of the three databases and signs in with a recovery code.

## 6. Stop and remove

```sh
docker compose down        # keeps the volumes (data, secrets, backups)
docker compose down -v     # deletes them: only after copying the backups and the secret key
```

## The server image

`deploy/server/Dockerfile` builds `diwan-server`, the Go node. Its entrypoint puts `DATABASE_URL`
together from a password file, so the password is never in the Compose file, `docker inspect` or
the logs, then runs `appnode serve --external`. The node uses the Postgres service on the
internal network (no TLS there) and does not start a database of its own. It applies its
migrations before it listens, and `GET /v1/health` is 200 only when that has succeeded. While
there is no owner, it prints the setup code on stderr:

```text
diwan-server: setup code XXXX-XXXX-XXXX (valid until …)
```

Compose sets these; they matter only if you run the image some other way:

| Variable | Default | Meaning |
|---|---|---|
| `APP_DATABASE_PASSWORD_FILE` | required, unless `DATABASE_URL` is set | File holding the role's password (lowercase hex, as `secrets` makes it) |
| `APP_DATABASE_HOST` | `postgres` | Postgres host |
| `APP_DATABASE_PORT` | `5432` | Postgres port |
| `APP_DATABASE_USER` | `diwan` | Role the server connects as |
| `APP_DATABASE_NAME` | `diwan` | Database |

The build stage uses the Go version in `.go-version`. Update the version and digest in the [server Dockerfile](server/Dockerfile) when the Go pin changes.

Set `DATABASE_URL` instead to give the whole URL yourself. The runtime image is the Go node
(`appnode`) and its entrypoint: no toolchain, and no shell as the server process.

## Test

Two suites cover this folder. The first reads the Compose file, the scripts and `.env.example`
without Docker and runs with every `pnpm verify`: pinned images, no published port beyond the
API on loopback, least privilege, secrets as files, and every setting documented.

```sh
pnpm --filter @diwan/desktop exec vitest run src/server-connection/compose.static.test.ts
```

The second starts the real stack and needs Docker with Compose. It is opt-in, so CI does not
run it: run it after changing anything here.

```sh
APP_COMPOSE_TEST=1 pnpm --filter @diwan/desktop exec vitest run src/server-connection/compose.integration.test.ts
```

It builds the server image under a tag of its own (removed afterwards), runs two stacks on
ports Docker picks, and takes about 5 minutes. Run it from a checkout Docker can bind-mount:
Docker Desktop does not share `/private`, so not from `/private/tmp` or `/var/folders`.

The Temporal part follows the upstream Compose examples, now in
[temporalio/temporal-server-operations › compose](https://github.com/temporalio/temporal-server-operations/tree/main/compose).
