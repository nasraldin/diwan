import { afterEach, expect, it, vi } from "vitest";

const exporter = "./export-variables.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

it("exports selected collections and resolves colour aliases by variable name", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal("figma", {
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
  });
  await import(exporter);

  const output: unknown = JSON.parse(String(log.mock.calls[0]?.[0] ?? ""));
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
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const failure = new Error("Variable collection unavailable");
  vi.stubGlobal("figma", {
    variables: { getLocalVariableCollectionsAsync: () => Promise.reject(failure) },
  });
  await import(exporter);

  expect(log).not.toHaveBeenCalled();
  expect(error).toHaveBeenCalledExactlyOnceWith("Could not export Diwan variables from Figma.", failure);
});
