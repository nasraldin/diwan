import { catalogs, locales } from "@diwan/i18n";
import { describe, expect, it } from "vitest";

import {
  COMPONENT_NAMES,
  CONTROL_PLANE_ERROR_CODES,
  CONTROL_PLANE_PHASES,
  KEYRING_ERROR_CODES,
  ControlPlaneFailure,
  controlPlaneError,
} from "./status.js";

const text = (locale: (typeof locales)[number], key: string): string | undefined =>
  (catalogs[locale] as Record<string, string>)[key];

const expected = [
  ...CONTROL_PLANE_ERROR_CODES.map((code) => `controlPlane.error.${code}`),
  ...KEYRING_ERROR_CODES.map((code) => `controlPlane.error.${code}.linux`),
  ...CONTROL_PLANE_PHASES.map((phase) => `controlPlane.phase.${phase}`),
  ...COMPONENT_NAMES.map((name) => `controlPlane.component.${name}`),
  "controlPlane.action.retry",
];

describe("control-plane text (docs/19)", () => {
  it.each(expected)("%s has text in English and Arabic", (key) => {
    for (const locale of locales)
      expect(text(locale, key)?.trim(), `${locale} ${key}`).toBeTruthy();
  });

  it("has no controlPlane.* key left over from a removed code", () => {
    const keys = Object.keys(catalogs.en).filter((key) => key.startsWith("controlPlane."));
    expect(keys.sort()).toEqual([...expected].sort());
  });

  it("every error points at its key", () => {
    for (const code of CONTROL_PLANE_ERROR_CODES) {
      expect(new ControlPlaneFailure(code, "temporal", "detail").toError()).toEqual(
        controlPlaneError(code, "temporal"),
      );
      expect(controlPlaneError(code, null, "darwin").messageKey).toBe(`controlPlane.error.${code}`);
    }
  });

  it("tells a Linux owner about their keyring, not the macOS Keychain (DIW-889)", () => {
    for (const code of KEYRING_ERROR_CODES) {
      expect(controlPlaneError(code, null, "linux").messageKey).toBe(
        `controlPlane.error.${code}.linux`,
      );
      expect(text("en", `controlPlane.error.${code}.linux`)).not.toMatch(/Keychain/);
    }
    expect(controlPlaneError("start_timeout", null, "linux").messageKey).toBe(
      "controlPlane.error.start_timeout",
    );
  });
});
