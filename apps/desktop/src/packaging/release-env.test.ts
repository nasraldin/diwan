import { describe, expect, it } from "vitest";

import { releaseEnv } from "./release-env.js";

const SIGNING = {
  CSC_LINK: "base64-p12",
  CSC_NAME: "Developer ID Application: Owner (ABCDE12345)",
  APPLE_API_KEY: "/tmp/key.p8",
  APPLE_API_KEY_ID: "KEYID12345",
  APPLE_API_ISSUER: "00000000-0000-0000-0000-000000000000",
};

describe("releaseEnv", () => {
  it("leaves a local build alone: no bundle ID override, no notarisation, no passkeys", () => {
    expect(releaseEnv({})).toEqual({ appId: undefined, notarize: false, passkeys: {} });
  });

  it("takes the bundle ID and notarises when all three notarisation values are there", () => {
    const env = releaseEnv({ ...SIGNING, APP_BUNDLE_ID: "com.example.app" });
    expect(env.appId).toBe("com.example.app");
    expect(env.notarize).toBe(true);
    expect(releaseEnv({ ...SIGNING, APPLE_API_ISSUER: "" }).notarize).toBe(false);
  });

  it("hands the generic passkey values to the names the passkey build reads", () => {
    const env = releaseEnv({
      PASSKEY_RP_ID: "example.com",
      APPLE_TEAM_ID: "ABCDE12345",
      MACOS_PROVISIONING_PROFILE: "/tmp/app.provisionprofile",
    });
    expect(env.passkeys).toEqual({
      DIWAN_RP_ID: "example.com",
      DIWAN_TEAM_ID: "ABCDE12345",
      DIWAN_PROVISIONING_PROFILE: "/tmp/app.provisionprofile",
    });
  });

  it("hands on no passkey value until all three are set (the team ID alone is always there)", () => {
    expect(releaseEnv({ APPLE_TEAM_ID: "ABCDE12345" }).passkeys).toEqual({});
    expect(
      releaseEnv({ APPLE_TEAM_ID: "ABCDE12345", PASSKEY_RP_ID: "example.com" }).passkeys,
    ).toEqual({});
  });

  it("refuses a release that would not be signed or notarised", () => {
    expect(() => releaseEnv({ RELEASE: "1" })).toThrow("a release must be signed");
    expect(() => releaseEnv({ ...SIGNING, RELEASE: "1", APPLE_API_ISSUER: "" })).toThrow(
      "a release must be notarised",
    );
    expect(releaseEnv({ ...SIGNING, RELEASE: "1" }).notarize).toBe(true);
  });
});
