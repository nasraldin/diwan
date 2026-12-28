import { execFileSync } from "node:child_process";
import { GIT } from "../governance/git-path.mjs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function checkRust(manifests, run) {
  const roots = new Set();
  for (const manifest of manifests) {
    const root = run([
      "locate-project",
      "--workspace",
      "--message-format",
      "plain",
      "--manifest-path",
      manifest,
    ]).trim();
    if (!root) throw new Error("Missing Cargo workspace for " + manifest);
    if (roots.has(root)) continue;
    roots.add(root);
    run([
      "clippy",
      "--manifest-path",
      root,
      "--locked",
      "--workspace",
      "--all-targets",
      "--",
      "-D",
      "warnings",
    ]);
  }
  return roots.size;
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const manifests = execFileSync(GIT, ["ls-files", "-z", "--", "Cargo.toml", "*/Cargo.toml"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
  const count = checkRust(manifests, (args) =>
    execFileSync("cargo", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }),
  );
  console.log(
    count
      ? `Clippy passed for ${count} workspace(s)`
      : "Rust not applicable (no tracked Cargo.toml)",
  );
}
