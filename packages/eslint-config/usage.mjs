// Use the classic parser already pinned for ESLint. The workspace compiler is TS 7.
import ts from "typescript";
import { posix as path } from "node:path";

export function references(file, source) {
  if (file.endsWith(".css")) {
    return Array.from(
      source.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:@import\s+|url\(\s*)["']([^"']+)["']/g),
      (m) => m[1],
    );
  }
  const refs = [];
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier)
      refs.push(node.moduleSpecifier.text);
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.text === "require") &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    )
      refs.push(node.arguments[0].text);
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      refs.push(node.argument.literal.text);
    ts.forEachChild(node, visit);
  }
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest));
  return refs;
}

// Production, build scripts and tests share a resolver. Visit in that order so tests
// cannot make a runtime dependency or an otherwise unused production module reachable.
export function unused(manifest, files, entries, tools = [], tests = []) {
  const runtime = new Set(Object.keys(manifest.dependencies ?? {}));
  const dev = new Set(Object.keys(manifest.devDependencies ?? {}));
  const commands = new Set(
    Object.values(manifest.scripts ?? {}).flatMap((script) =>
      script.split(/&&|\|\|?|;/).map((part) => part.trim().split(/\s+/)[0]),
    ),
  );
  for (const command of commands) dev.delete(command);
  if (commands.has("tsc")) dev.delete("typescript");
  if (commands.has("eslint")) dev.delete("@diwan/eslint-config");
  if (commands.has("vitest")) dev.delete("@vitest/coverage-v8");
  if (manifest.name === "@diwan/api-client") dev.delete("@bufbuild/protoc-gen-es");
  dev.delete("@types/node");
  // The repository provides these tools to every workspace.
  if (manifest.name === "diwan") {
    for (const tool of ["typescript", "vite", "vitest", "@vitest/coverage-v8"]) dev.delete(tool);
  }

  const source = new Set(
    [...files.keys()].filter((f) => f.startsWith("src/") && !/\.(?:d\.ts|json|yaml)$/.test(f)),
  );
  const visited = new Set();
  const missing = [];
  for (const [mode, roots] of [
    ["production", entries],
    ["build", tools],
    ["test", tests],
  ]) {
    const todo = new Set(roots);
    for (const file of todo) {
      if (visited.has(file)) continue;
      visited.add(file);
      if (!files.has(file)) {
        missing.push(file);
        continue;
      }
      if (mode !== "test" || /(?:\.test[.-]|\/test-)/.test(file)) source.delete(file);
      for (const ref of references(file, files.get(file))) {
        if (!ref.startsWith(".")) {
          const dependency = ref
            .split("/")
            .slice(0, ref.startsWith("@") ? 2 : 1)
            .join("/");
          if (mode === "production") runtime.delete(dependency);
          dev.delete(dependency);
          dev.delete("@types/" + dependency);
          continue;
        }
        const target = path.join(path.dirname(file), ref);
        const stem = target.replace(/^dist\//, "src/").replace(/\.[cm]?jsx?$/, "");
        const resolved = [
          target,
          stem + ".ts",
          stem + ".tsx",
          stem + ".cts",
          stem + ".mts",
          stem + "/index.ts",
        ].find((candidate) => files.has(candidate));
        if (resolved) todo.add(resolved);
      }
    }
  }
  return [...missing, ...source, ...runtime, ...dev];
}
