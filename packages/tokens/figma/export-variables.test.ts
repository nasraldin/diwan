import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";

const filename = fileURLToPath(new URL("./export-variables.js", import.meta.url));
const exporter = new Script(readFileSync(filename, "utf8"), { filename });

it("exports selected collections and resolves colour aliases by variable name", async () => {
  const log = vi.fn<(value: string) => void>();
  const error = vi.fn();
  const result: unknown = exporter.runInNewContext({
    console: { log, error },
    figma: {
      fileKey: "fixture",
      variables: {
        getLocalVariableCollectionsAsync: () =>
          Promise.resolve([
            {
              name: "Color",
              modes: [{ modeId: "light", name: "Light" }],
              variableIds: ["primary", "background"],
            },
            { name: "Experiments", modes: [], variableIds: [] },
          ]),
        getLocalVariablesAsync: () =>
          Promise.resolve([
            {
              id: "primary",
              name: "primary",
              resolvedType: "COLOR",
              valuesByMode: { light: { r: 1, g: 0, b: 0.5, a: 0.5 } },
            },
            {
              id: "background",
              name: "background",
              resolvedType: "COLOR",
              valuesByMode: { light: { type: "VARIABLE_ALIAS", id: "primary" } },
            },
          ]),
      },
    },
  });
  await Promise.resolve(result);

  const output: unknown = JSON.parse(log.mock.calls[0]?.[0] ?? "");
  expect(output).toEqual({
    fileKey: "fixture",
    collections: [
      {
        name: "Color",
        modes: ["Light"],
        variables: [
          { name: "primary", type: "COLOR", codeSyntax: {}, values: { Light: "#FF008080" } },
          {
            name: "background",
            type: "COLOR",
            codeSyntax: {},
            values: { Light: { alias: "primary" } },
          },
        ],
      },
    ],
  });
  expect(error).not.toHaveBeenCalled();
});

it("reports a rejected Figma request without emitting a partial export", async () => {
  const log = vi.fn();
  const error = vi.fn();
  const failure = new Error("Variable collection unavailable");
  const result: unknown = exporter.runInNewContext({
    console: { log, error },
    figma: {
      variables: { getLocalVariableCollectionsAsync: () => Promise.reject(failure) },
    },
  });
  await Promise.resolve(result);

  expect(log).not.toHaveBeenCalled();
  expect(error).toHaveBeenCalledExactlyOnceWith("Could not export Diwan variables from Figma.", failure);
});
