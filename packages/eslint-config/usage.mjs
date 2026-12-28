// Use the classic parser already pinned for ESLint. The workspace compiler is TS 7.
import ts from "typescript";
import { posix as path } from "node:path";

function references(file, source) {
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

// Follow imports from entry points. An isolated cycle has no reachable member.
export function unused(manifest, files, entries) {
  const dependencies = new Set(
    Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }),
  );
  // Tools run by the package manager, type resolution, code generation and CI.
  const commands = Object.values(manifest.scripts ?? {})
    .join(" ")
    .split(/\s+/);
  for (const dep of dependencies) {
    if (
      commands.includes(dep) ||
      (dep === "typescript" && commands.includes("tsc")) ||
      (dep === "@diwan/eslint-config" && commands.includes("eslint")) ||
      (dep === "@vitest/coverage-v8" && commands.includes("vitest")) ||
      (dep === "@bufbuild/protoc-gen-es" && manifest.name === "@diwan/api-client") ||
      dep === "@types/node"
    )
      dependencies.delete(dep);
  }
  // The root provides compiler, bundler and test infrastructure for all workspaces.
  if (manifest.name === "diwan") {
    for (const tool of ["typescript", "vite", "vitest", "@vitest/coverage-v8"])
      dependencies.delete(tool);
  }
  const todo = new Set(entries);
  const source = new Set(
    [...files.keys()].filter((f) => f.startsWith("src/") && !f.endsWith(".d.ts")),
  );
  for (const file of todo) {
    if (!files.has(file)) continue;
    source.delete(file);
    for (const ref of references(file, files.get(file))) {
      if (!ref.startsWith(".")) {
        const dependency = ref
          .split("/")
          .slice(0, ref.startsWith("@") ? 2 : 1)
          .join("/");
        dependencies.delete(dependency);
        dependencies.delete("@types/" + dependency);
        continue;
      }
      const target = path.join(path.dirname(file), ref);
      const stem = target.replace(/\.[cm]?jsx?$/, "");
      for (const candidate of [
        target,
        stem + ".ts",
        stem + ".tsx",
        stem + ".cts",
        stem + ".mts",
        stem + "/index.ts",
      ]) {
        if (files.has(candidate)) {
          todo.add(candidate);
          break;
        }
      }
    }
  }
  return [...source, ...dependencies];
}
