import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { RELEASE_SECRETS, secretsOutsideRelease } from "./release-secrets.mjs";

describe("secretsOutsideRelease", () => {
  it("lets only the release workflow name a signing secret", () => {
    const files = [
      { path: ".github/workflows/release.yml", text: "x: ${{ secrets.CSC_LINK }}" },
      { path: ".github/workflows/ci.yml", text: "y: ${{ secrets.APPLE_API_KEY }}" },
      { path: ".github/workflows/sonarqube.yml", text: "z: ${{ secrets.SONAR_TOKEN }}" },
      { path: ".github/workflows/other.yml", text: "w: ${{ secrets['CSC_KEY_PASSWORD'] }}" },
    ];
    assert.deepEqual(secretsOutsideRelease(files), [
      ".github/workflows/ci.yml: names the signing secret APPLE_API_KEY; only .github/workflows/release.yml may (DIW-927)",
      ".github/workflows/other.yml: names the signing secret CSC_KEY_PASSWORD; only .github/workflows/release.yml may (DIW-927)",
    ]);
  });

  it("also catches lower case, every secret at once, dynamic lookups and inherited secrets", () => {
    const texts = [
      "a: ${{ secrets.csc_link }}",
      "b: ${{ toJSON(secrets) }}",
      "c: ${{ secrets[matrix.name] }}",
      "    secrets: inherit",
      "    secrets:\n      inherit",
      "d: ${{ secrets [ 'Apple_Api_Key' ] }}",
    ];
    for (const text of texts) {
      assert.equal(
        secretsOutsideRelease([{ path: ".github/workflows/x.yml", text }]).length,
        1,
        text,
      );
    }
    assert.deepEqual(
      secretsOutsideRelease([
        { path: ".github/workflows/x.yml", text: "e: ${{ secrets.GITHUB_TOKEN }}" },
      ]),
      [],
    );
  });

  it("covers every signing secret the design lists", () => {
    assert.deepEqual([...RELEASE_SECRETS].sort(), [
      "APPLE_API_ISSUER",
      "APPLE_API_KEY",
      "APPLE_API_KEY_ID",
      "CSC_KEY_PASSWORD",
      "CSC_LINK",
      "MACOS_PROVISIONING_PROFILE",
    ]);
  });
});
