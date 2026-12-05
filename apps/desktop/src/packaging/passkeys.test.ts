import { describe, expect, it } from "vitest";

import {
  PasskeyBuildError,
  appEntitlementsPlist,
  appSiteAssociation,
  isMainApp,
  packagedPasskeys,
  passkeyBuild,
} from "./passkeys.js";

const APP_ID = "com.nasraldin.diwan";
const SIGNED = {
  CSC_NAME: "Developer ID Application: Owner (ABCDE12345)",
  APP_RP_ID: "diwan.example.com",
  APP_TEAM_ID: "ABCDE12345",
  APP_PROVISIONING_PROFILE: "/secure/Diwan.provisionprofile",
};

describe("passkeyBuild", () => {
  it("is off unless asked for: an ad-hoc build has password and recovery codes only", () => {
    expect(passkeyBuild({}, APP_ID)).toBeNull();
    expect(packagedPasskeys(null)).toEqual({
      rpId: null,
      keychainAccessGroup: null,
      platformPasskeys: false,
    });
  });

  it("derives the keychain access group Touch ID credentials live in", () => {
    const build = passkeyBuild(SIGNED, APP_ID);
    expect(build?.keychainAccessGroup).toBe("ABCDE12345.com.nasraldin.diwan.webauthn");
    expect(packagedPasskeys(build)).toEqual({
      rpId: "diwan.example.com",
      keychainAccessGroup: "ABCDE12345.com.nasraldin.diwan.webauthn",
      platformPasskeys: false,
    });
  });

  it.each([
    ["part of the settings", { APP_RP_ID: "diwan.example.com" }],
    ["an ad-hoc signature", { ...SIGNED, CSC_NAME: "" }],
    ["a URL as RP ID", { ...SIGNED, APP_RP_ID: "https://diwan.example.com" }],
    ["a short team id", { ...SIGNED, APP_TEAM_ID: "ABC" }],
    [
      "another file type",
      { ...SIGNED, APP_PROVISIONING_PROFILE: "/secure/profile.mobileprovision" },
    ],
  ])("refuses %s", (_name, env) => {
    expect(() => passkeyBuild(env, APP_ID)).toThrow(PasskeyBuildError);
  });
});

describe("appEntitlementsPlist", () => {
  it("keeps JIT and adds the identifiers and the keychain group Touch ID needs", () => {
    const build = passkeyBuild(SIGNED, APP_ID);
    if (build === null) throw new Error("no build");
    const plist = appEntitlementsPlist(build);
    expect(plist).toContain("<key>com.apple.security.cs.allow-jit</key>");
    expect(plist).toContain("<string>ABCDE12345.com.nasraldin.diwan</string>");
    expect(plist).toContain("<string>ABCDE12345.com.nasraldin.diwan.webauthn</string>");
    expect(plist).not.toContain("associated-domains");
  });

  it("adds Associated Domains for platform passkeys, in developer mode when asked", () => {
    const build = passkeyBuild(
      { ...SIGNED, APP_PLATFORM_PASSKEYS: "1", APP_ASSOCIATED_DOMAINS_DEVELOPER: "1" },
      APP_ID,
    );
    if (build === null) throw new Error("no build");
    expect(appEntitlementsPlist(build)).toContain(
      "<string>webcredentials:diwan.example.com?mode=developer</string>",
    );
    expect(JSON.parse(appSiteAssociation(build))).toEqual({
      webcredentials: { apps: ["ABCDE12345.com.nasraldin.diwan"] },
    });
  });
});

describe("isMainApp", () => {
  it("is the bundle itself, not its helper apps", () => {
    expect(isMainApp("/out/mac-arm64/Diwan.app")).toBe(true);
    expect(
      isMainApp("/out/mac-arm64/Diwan.app/Contents/Frameworks/Diwan Helper (Renderer).app"),
    ).toBe(false);
  });
});
