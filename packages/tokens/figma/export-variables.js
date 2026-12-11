// Paste into the Figma Desktop DevTools console on Diwan — Design System (JxR18l6GTSHFpcfXbFd2I2),
// or run via Figma MCP use_figma on that file to regenerate packages/tokens/figma/variables.json.
async function exportVariables() {
  const COLLECTIONS = new Set([
    "Primitives",
    "Color",
    "Dimension",
    "Language",
    "Accent",
    "Font options",
    "Brand",
  ]);
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  const vars = await figma.variables.getLocalVariablesAsync();
  const byId = new Map(vars.map((v) => [v.id, v]));
  const hex = (c) => {
    const b = (n) => Math.round(n * 255).toString(16).padStart(2, "0").toUpperCase();
    const a = c.a === undefined || c.a >= 0.999 ? "" : b(c.a);
    return `#${b(c.r)}${b(c.g)}${b(c.b)}${a}`;
  };
  const out = {
    fileKey: figma.fileKey ?? "JxR18l6GTSHFpcfXbFd2I2",
    collections: cols
      .filter((c) => COLLECTIONS.has(c.name))
      .map((c) => ({
        name: c.name,
        modes: c.modes.map((m) => m.name),
        variables: c.variableIds
          .map((id) => byId.get(id))
          .filter(Boolean)
          .map((v) => ({
            name: v.name,
            type: v.resolvedType,
            codeSyntax: v.codeSyntax ?? {},
            values: Object.fromEntries(
              c.modes.map((m) => {
                const raw = v.valuesByMode[m.modeId];
                if (raw && typeof raw === "object" && raw.type === "VARIABLE_ALIAS") {
                  return [m.name, { alias: byId.get(raw.id)?.name ?? raw.id }];
                }
                if (v.resolvedType === "COLOR" && raw && typeof raw === "object") {
                  return [m.name, hex(raw)];
                }
                return [m.name, raw];
              }),
            ),
          })),
      })),
  };
  console.log(JSON.stringify(out, null, 2));
}

try {
  await exportVariables();
} catch (error) {
  console.error("Could not export Diwan variables from Figma.", error);
}
