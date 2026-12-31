import { spawnSync } from "node:child_process";
import { access, constants, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { beforeAll, describe, expect, it } from "vitest";

/**
 * DIW-115 without Docker: what `deploy/docker-compose.yaml` and its scripts promise in
 * docs/03 §5 and docs/14 (no public ports, pinned images, least privilege, every setting
 * documented), read from the files. Always runs, so `pnpm verify` and CI notice a change to
 * `deploy/**`. Whether the stack really comes up, backs up and restores is the gated suite
 * (`compose.integration.test.ts`, APP_COMPOSE_TEST=1).
 *
 * The Compose file is read as text: no YAML parser is a dependency of this package, and the
 * file keeps one fixed layout (two-space service names under `services:`).
 */

const DEPLOY = fileURLToPath(new URL("../../../../deploy/", import.meta.url));
const ENV_EXAMPLE = fileURLToPath(new URL("../../../../.env.example", import.meta.url));

let compose = "";
let envExample = "";
let services = new Map<string, string>();

/** Each service's own block of the Compose file, by name. */
function serviceBlocks(text: string): Map<string, string> {
  const start = text.indexOf("\nservices:\n");
  const end = text.indexOf("\nvolumes:\n", start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  const body = text.slice(start + "\nservices:\n".length, end);
  const blocks = new Map<string, string>();
  let name = "";
  for (const line of body.split("\n")) {
    // A commented-out line says nothing about the stack: the checks below never see one.
    if (/^\s*#/.test(line)) continue;
    const header = /^ {2}([a-z][a-z0-9-]*):$/.exec(line);
    if (header?.[1] !== undefined) {
      name = header[1];
      blocks.set(name, "");
    } else if (name !== "") {
      blocks.set(name, `${blocks.get(name) ?? ""}${line}\n`);
    }
  }
  return blocks;
}

const block = (name: string): string => {
  const found = services.get(name);
  if (found === undefined) throw new Error(`no service ${name} in the Compose file`);
  return found;
};

/** The lines of a service's `ports:` list. */
function publishedPorts(text: string): string[] {
  const lines = text.split("\n");
  const at = lines.findIndex((line) => /^ {4}ports:$/.test(line));
  if (at === -1) return [];
  const ports: string[] = [];
  for (const line of lines.slice(at + 1)) {
    if (/^ {6}#/.test(line)) continue;
    const entry = /^ {6}- "?([^"]+)"?$/.exec(line);
    if (entry?.[1] === undefined) break;
    ports.push(entry[1]);
  }
  return ports;
}

/** A service's `depends_on` entries (`name: { condition: … }`), read from that block only. */
function dependsOn(text: string): string[] {
  const lines = text.split("\n");
  const at = lines.findIndex((line) => /^ {4}depends_on:$/.test(line));
  if (at === -1) return [];
  const entries: string[] = [];
  for (const line of lines.slice(at + 1)) {
    const entry = /^ {6}([a-z][a-z0-9-]*: \{ condition: [a-z_]+ \})$/.exec(line);
    if (entry?.[1] === undefined) break;
    entries.push(entry[1]);
  }
  return entries;
}

/** The Compose file without whole-line comments. */
const uncommented = (text: string): string =>
  text
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");

const LONG_RUNNING = ["postgres", "server", "backup"];
const ONE_SHOT = ["secrets", "db-access"];

beforeAll(async () => {
  compose = await readFile(`${DEPLOY}docker-compose.yaml`, "utf8");
  envExample = await readFile(ENV_EXAMPLE, "utf8");
  services = serviceBlocks(compose);
});

describe("Compose deploy, read without Docker (deploy/docker-compose.yaml)", () => {
  it("keeps the one layout these checks can read, so none of them passes on a form it skips", () => {
    const text = uncommented(compose);
    // Ports are a block list (read by publishedPorts), never a flow list or a string.
    expect(text).not.toMatch(/^[ \t]+ports:[ \t]*\S/m);
    // Environment is a mapping (KEY: value), never `- KEY=value` or a file the checks can't see.
    expect(text).not.toMatch(/^[ \t]+- [A-Z][A-Z0-9_]*=/m);
    expect(text).not.toMatch(/^[ \t]+env_file:/m);
    // No value carries a trailing comment, so a pinned-looking image can't hide behind one.
    expect(text).not.toMatch(/^[ \t]+[a-z_-]+:[^#\n]*[ \t]#/m);
    // Capabilities are added in flow form, on one line, where the check reads them.
    expect(text).not.toMatch(/^[ \t]+cap_add:[ \t]*$/m);
    // depends_on is a block of `name: { condition: … }` entries (read by dependsOn).
    for (const [name, body] of services) {
      const declared = /^ {4}depends_on:/m.test(body);
      expect(declared ? dependsOn(body).length : 0, name).toBe(
        (body.match(/^ {6}[a-z][a-z0-9-]*: \{ condition:/gm) ?? []).length,
      );
      if (declared) expect(body, name).toMatch(/^ {4}depends_on:$/m);
    }
  });

  it("defines exactly the services of docs/03 §5", () => {
    expect([...services.keys()].sort()).toEqual([...LONG_RUNNING, ...ONE_SHOT].sort());
  });

  it("builds the server with the Go version pinned by the checkout", async () => {
    const [dockerfile, version] = await Promise.all([
      readFile(`${DEPLOY}server/Dockerfile`, "utf8"),
      readFile(new URL("../../../../.go-version", import.meta.url), "utf8"),
    ]);
    const image = /^ARG GO_IMAGE=golang:(?<version>[0-9.]+)-[a-z]+@sha256:[a-f0-9]{64}$/mu.exec(
      dockerfile,
    );
    expect(image?.groups?.["version"]).toBe(version.trim());
  });

  it("pins every image by version and digest, except the server image it builds", () => {
    const text = uncommented(compose);
    const lines = text.split("\n").filter((line) => /^\s*(?:image|x-[a-z-]+-image):/.test(line));
    const images = lines
      .map((line) => /^\s*(?:image|x-[a-z-]+-image):\s*(?:&\S+\s+)?(\S+)$/.exec(line)?.[1] ?? line)
      .filter((image) => !image.startsWith("*"));
    expect(images).toHaveLength(2);
    // Every alias names a pinned anchor above.
    for (const line of lines) {
      const alias = /^\s*image: \*([a-z-]+)$/.exec(line)?.[1];
      if (alias !== undefined) expect(text, alias).toMatch(new RegExp(`&${alias} \\S+@sha256:`));
    }
    for (const image of images) {
      if (image.startsWith("diwan-server:")) continue;
      expect(image).toMatch(/^[a-z0-9./-]+:\d+\.\d+(\.\d+)?[a-z0-9.-]*@sha256:[0-9a-f]{64}$/);
    }
    // The built image is the Go node, the only unpinned one, built from this repository.
    expect(block("server")).toContain("dockerfile: deploy/server/Dockerfile");
  });

  it("publishes nothing from Postgres, the backup service or the setup steps", () => {
    for (const name of ["postgres", "backup", ...ONE_SHOT]) {
      expect(publishedPorts(block(name)), name).toEqual([]);
    }
  });

  it("publishes the API on loopback unless the operator says otherwise", () => {
    expect(publishedPorts(block("server"))).toEqual([
      "${APP_PUBLISH_ADDRESS:-127.0.0.1}:${APP_PUBLISH_PORT:-4310}:4310",
    ]);
    // The step that runs first refuses every-interface publishing unless it is asked for.
    expect(block("secrets")).toContain("APP_PUBLISH_ADDRESS: ${APP_PUBLISH_ADDRESS:-127.0.0.1}");
    expect(block("secrets")).toContain(
      "APP_PUBLISH_ALL_INTERFACES: ${APP_PUBLISH_ALL_INTERFACES:-}",
    );
  });

  it("passes only the names of legacy Compose settings to the startup check", () => {
    const settings = new Set(
      [...uncommented(compose).matchAll(/\$\{APP_([A-Z_]+):-/g)].map(([, suffix]) => suffix),
    );
    const checks = [...block("secrets").matchAll(/\$\{DIWAN_([A-Z_]+)\+DIWAN_\1\}/g)].map(
      ([, suffix]) => suffix,
    );
    expect(checks.sort()).toEqual([...settings].sort());
  });

  it.skipIf(process.platform === "win32")(
    "refuses a legacy backup location before checking the address or touching files",
    () => {
      const result = spawnSync("sh", [`${DEPLOY}secrets/secrets.sh`, "ensure"], {
        encoding: "utf8",
        env: {
          APP_LEGACY_COMPOSE_SETTINGS: " DIWAN_BACKUP_DIR ",
          APP_PUBLISH_ADDRESS: "0.0.0.0",
        },
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Rename the old DIWAN_ Compose settings to APP_");
      expect(result.stderr).toContain("DIWAN_BACKUP_DIR");
    },
  );

  it("keeps Postgres on a network with no route out of the host", () => {
    expect(compose).toMatch(/\nnetworks:\n(?: {2}#.*\n)* {2}backend:\n {4}internal: true\n/);
    for (const name of ["postgres", "backup", "db-access"]) {
      expect(block(name), name).toMatch(/^ {4}networks: \[backend\]$/m);
    }
    expect(block("secrets")).toMatch(/^ {4}network_mode: none$/m);
  });

  it("runs every service read-only, with no capabilities and no privilege gain", () => {
    for (const anchor of ["x-hardened: &hardened", "x-one-shot: &one-shot"]) {
      const at = compose.indexOf(anchor);
      expect(at, anchor).toBeGreaterThan(-1);
      const settings = compose.slice(at, compose.indexOf("\n\n", at));
      expect(settings).toContain("read_only: true");
      expect(settings).toContain("cap_drop: [ALL]");
      expect(settings).toContain('security_opt: ["no-new-privileges:true"]');
    }
    for (const name of LONG_RUNNING) {
      expect(block(name), name).toMatch(/^ {4}<<: \*hardened$/m);
    }
    for (const name of ONE_SHOT) {
      expect(block(name), name).toMatch(/^ {4}<<: \*one-shot$/m);
    }
    // Only the secrets step adds capabilities back, and only the three it needs.
    expect(uncommented(compose).match(/cap_add/g)).toHaveLength(1);
    for (const [name, text] of services) {
      const added = /^ {4}cap_add: \[(.*)\]$/m.exec(text)?.[1];
      expect(added, name).toBe(name === "secrets" ? "CHOWN, FOWNER, DAC_READ_SEARCH" : undefined);
      expect(text, name).not.toMatch(/privileged:|pid: host|network_mode: host/);
    }
  });

  it("keeps secrets in files: no password, key or token value in the Compose file", () => {
    const assignments = [...compose.matchAll(/^\s+([A-Z][A-Z0-9_]*): (.*)$/gm)];
    for (const [, name = "", value = ""] of assignments) {
      if (!/PASSWORD|SECRET|TOKEN|KEY/.test(name)) continue;
      // A secret setting is always the path of a file in the secrets volume.
      expect(name, name).toMatch(/_FILE$/);
      expect(value, name).toMatch(/^\/run\/diwan-secrets\/[a-z-]+$/);
    }
    expect(block("postgres")).toContain("- secrets:/run/diwan-secrets:ro");
    expect(block("server")).toContain("- secrets:/run/diwan-secrets:ro");
  });

  it("checks the database volume before starting either the server or backups", () => {
    const waits = (name: string) => dependsOn(block(name));
    expect(waits("postgres")).toContain("secrets: { condition: service_completed_successfully }");
    expect(waits("db-access")).toContain("postgres: { condition: service_healthy }");
    for (const name of ["server", "backup"]) {
      expect(waits(name)).toContain("postgres: { condition: service_healthy }");
      expect(waits(name)).toContain("db-access: { condition: service_completed_successfully }");
    }
    expect(block("backup")).not.toMatch(/^ {6}server:/m);
  });

  it.skipIf(process.platform !== "linux")(
    "refuses unsupported volumes and never restores or prunes multi-database backups",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "diwan-backup-"));
      try {
        const env = {
          APP_BACKUPS_DIR: root,
          APP_SECRETS_DIR: root,
          APP_BACKUP_KEEP: "1",
          PATH: root + ":/usr/bin:/bin",
        };
        const run = (script: string, action: string) =>
          spawnSync("sh", [DEPLOY + "backup/" + script + ".sh", action], { env, encoding: "utf8" });
        await writeFile(join(root, "postgres-password"), "fixture");
        await writeFile(join(root, "psql"), "#!/bin/sh\necho 2\n", { mode: 0o755 });
        for (const action of ["heal-access", "now"]) {
          const refused = run("backup", action);
          expect(refused.status).toBe(1);
          expect(refused.stderr).toContain("unsupported database volume");
        }
        const old = "20260101T000000Z";
        const current = "20260102T000000Z";
        for (const name of [old, current]) {
          const dir = join(root, name);
          await mkdir(dir);
          await writeFile(
            join(dir, "MANIFEST"),
            name === old ? "databases=diwan archives" : "databases=diwan",
          );
          await writeFile(join(dir, "diwan.dump"), "fixture");
          await writeFile(join(dir, "SHA256SUMS"), "fixture");
        }
        await writeFile(join(root, old, "archives.dump"), "preserve");
        expect(run("backup", "list").stdout.trim()).toBe(current);
        expect(run("backup", "prune").status).toBe(0);
        expect(await readFile(join(root, old, "archives.dump"), "utf8")).toBe("preserve");
        const restore = run("restore", old);
        expect(restore.status).toBe(1);
        expect(restore.stderr).toContain("unsupported backup set");
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  );

  it("gives the long-running services that others wait for a health check", () => {
    for (const name of ["postgres", "backup"]) {
      expect(block(name), name).toMatch(/^ {4}healthcheck:$/m);
    }
    expect(block("backup")).toContain('test: ["CMD", "/usr/local/bin/diwan-backup", "check"]');
  });

  it("lists every setting the Compose file reads in .env.example, with no value", () => {
    const read = new Set([...compose.matchAll(/\$\{(APP_[A-Z_]+)[:}]/g)].map((m) => m[1] ?? ""));
    expect(read.size).toBeGreaterThanOrEqual(15);
    for (const name of read) {
      // Placeholders only: a real value never belongs in the example file.
      expect(envExample, name).toMatch(new RegExp(`^${name}=$`, "m"));
    }
  });

  it("passes the backup service every setting its script reads", async () => {
    const script = await readFile(`${DEPLOY}backup/backup.sh`, "utf8");
    const read = new Set([...script.matchAll(/\$\{(APP_[A-Z_]+):-/g)].map((m) => m[1] ?? ""));
    // In-container paths and flags between the two scripts: fixed by the Compose mounts.
    for (const internal of [
      "APP_BACKUPS_DIR",
      "APP_SECRETS_DIR",
      "APP_BACKUP_LOCK_HELD",
      "APP_BACKUP_NO_PRUNE",
    ]) {
      read.delete(internal);
    }
    expect([...read].sort()).toEqual([
      "APP_BACKUP_AT",
      "APP_BACKUP_KEEP",
      "APP_BACKUP_KEEP_LABELLED",
      "APP_BACKUP_MAX_AGE_HOURS",
      "APP_BACKUP_RETRY_SECONDS",
    ]);
    for (const name of read) {
      expect(block("backup"), name).toMatch(
        new RegExp(`^ {6}${name}: \\$\\{${name}:-[^}]+\\}$`, "m"),
      );
    }
    // The defaults in the script and in the Compose file are the same.
    for (const [, name = "", fallback = ""] of script.matchAll(
      /\$\{(APP_BACKUP_[A-Z_]+):-([^}]+)\}/g,
    )) {
      if (!read.has(name)) continue;
      expect(block("backup"), name).toContain(`${name}: \${${name}:-${fallback}}`);
    }
    expect(block("backup")).toContain("TZ: ${APP_BACKUP_TZ:-UTC}");
  });

  it("mounts only scripts that exist and can be run, read-only", async () => {
    const mounts = [...compose.matchAll(/^\s+- \.\/([a-z/.-]+):(\/[^:\s]+)(:ro)?$/gm)];
    expect(mounts).toHaveLength(5);
    for (const [, source = "", target = "", readOnly] of mounts) {
      expect(readOnly, source).toBe(":ro");
      const mode = source.endsWith(".sh") ? constants.R_OK | constants.X_OK : constants.R_OK;
      await expect(access(`${DEPLOY}${source}`, mode), `${source} → ${target}`).resolves.toBe(
        undefined,
      );
    }
    for (const built of ["server/Dockerfile", "server/entrypoint.sh"]) {
      await expect(access(`${DEPLOY}${built}`, constants.R_OK), built).resolves.toBe(undefined);
    }
  });
});
