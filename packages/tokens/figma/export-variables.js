// Exports every local variable of "Diwan — Design System" (Figma file JxR18l6GTSHFpcfXbFd2I2)
// to the JSON shape stored in figma/variables.json.
//
// Run it read-only through the Figma Plugin API (Figma MCP `use_figma`, or a development plugin),
// then save the returned JSON as packages/tokens/figma/variables.json and run
// `pnpm --filter @diwan/tokens generate`. See docs/13 §3.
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

const localCollections = await figma.variables.getLocalVariableCollectionsAsync();
const collections = await localCollections.reduce(async (prev, c) => {
  const list = await prev;
  const loaded = await Promise.all(
    c.variableIds.map((id) => figma.variables.getVariableByIdAsync(id)),
  );
  const variables = await Promise.all(
    loaded.map(async (v) => {
      const values = Object.fromEntries(
        await Promise.all(
          c.modes.map(async (m) => {
            const x = v.valuesByMode[m.modeId];
            if (typeof x === "object" && x !== null && "type" in x && x.type === "VARIABLE_ALIAS") {
              return [m.name, { alias: (await figma.variables.getVariableByIdAsync(x.id)).name }];
            }
            if (typeof x === "object" && x !== null && "r" in x) return [m.name, toHex(x)];
            if (typeof x === "number") return [m.name, round(x)];
            return [m.name, x];
          }),
        ),
      );
      const codeSyntax = {};
      if (v.codeSyntax.WEB) codeSyntax.WEB = v.codeSyntax.WEB;
      if (v.codeSyntax.iOS) codeSyntax.iOS = v.codeSyntax.iOS;
      return { name: v.name, type: v.resolvedType, codeSyntax, values };
    }),
  );
  list.push({ name: c.name, modes: c.modes.map((m) => m.name), variables });
  return list;
}, Promise.resolve([]));

return { fileKey: "JxR18l6GTSHFpcfXbFd2I2", collections };
