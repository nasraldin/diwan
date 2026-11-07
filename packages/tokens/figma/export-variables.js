// Exports every local variable of "Diwan — Design System" (Figma file JxR18l6GTSHFpcfXbFd2I2)
// to the JSON shape stored in figma/variables.json.
//
// Run it read-only through the Figma Plugin API (Figma MCP `use_figma`, or a development plugin),
// then save the returned JSON as packages/tokens/figma/variables.json and run
// `pnpm --filter @diwan/tokens generate`. See packages/tokens/README.md.
//
// Shape: colours are #RRGGBB or #RRGGBBAA (8-bit, as Figma shows them), numbers are rounded
// to 4 decimals, aliases are { "alias": "<variable name>" }. Order follows Figma.

const round = (n) => Math.round(n * 10000) / 10000;
const hex2 = (f) =>
  Math.round(f * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
const toHex = ({ r, g, b, a = 1 }) =>
  "#" + hex2(r) + hex2(g) + hex2(b) + (Math.round(a * 255) === 255 ? "" : hex2(a));

const collections = [];
for (const c of await figma.variables.getLocalVariableCollectionsAsync()) {
  const variables = [];
  for (const id of c.variableIds) {
    const v = await figma.variables.getVariableByIdAsync(id);
    const values = {};
    for (const m of c.modes) {
      const x = v.valuesByMode[m.modeId];
      if (typeof x === "object" && x !== null && "type" in x && x.type === "VARIABLE_ALIAS") {
        values[m.name] = { alias: (await figma.variables.getVariableByIdAsync(x.id)).name };
      } else if (typeof x === "object" && x !== null && "r" in x) {
        values[m.name] = toHex(x);
      } else if (typeof x === "number") {
        values[m.name] = round(x);
      } else {
        values[m.name] = x;
      }
    }
    const codeSyntax = {};
    if (v.codeSyntax.WEB) codeSyntax.WEB = v.codeSyntax.WEB;
    if (v.codeSyntax.iOS) codeSyntax.iOS = v.codeSyntax.iOS;
    variables.push({ name: v.name, type: v.resolvedType, codeSyntax, values });
  }
  collections.push({ name: c.name, modes: c.modes.map((m) => m.name), variables });
}

return { fileKey: "JxR18l6GTSHFpcfXbFd2I2", collections };
