import { describe, expect, it } from "vitest";

import { DEVELOPMENT_RP_ID, RelyingPartyConfigError, relyingParty } from "./relying-party.js";

describe("relyingParty", () => {
  it("serves the page under the RP ID and accepts both Touch ID and platform passkey origins", () => {
    const rp = relyingParty({ DIWAN_RP_ID: "diwan.example.com" }, undefined);
    expect(rp).toEqual({
      rpId: "diwan.example.com",
      pageOrigin: "https://app.diwan.example.com",
      serverOrigins: ["https://app.diwan.example.com", "https://diwan.example.com"],
      keychainAccessGroup: null,
      platformPasskeys: false,
    });
  });

  it("uses the packaged domain and entitlements, the environment winning in development", () => {
    const packaged = {
      rpId: "owner.example",
      keychainAccessGroup: "ABCDE12345.io.github.nasraldin.diwan.webauthn",
      platformPasskeys: true,
    };
    expect(relyingParty({}, packaged)).toMatchObject({
      rpId: "owner.example",
      keychainAccessGroup: "ABCDE12345.io.github.nasraldin.diwan.webauthn",
      platformPasskeys: true,
    });
    expect(relyingParty({ DIWAN_RP_ID: "dev.example" }, packaged).rpId).toBe("dev.example");
  });

  it("falls back to a name that never leaves this Mac", () => {
    expect(relyingParty({}, undefined).rpId).toBe(DEVELOPMENT_RP_ID);
    expect(relyingParty({ DIWAN_RP_ID: "" }, {}).pageOrigin).toBe(
      `https://app.${DEVELOPMENT_RP_ID}`,
    );
  });

  it.each([
    "localhost",
    "https://diwan.example.com",
    "Diwan.Example.com",
    "diwan.example.com:443",
    "a..b",
  ])("refuses the RP ID %s (Chromium needs a registrable host under the page origin)", (rpId) => {
    expect(() => relyingParty({ DIWAN_RP_ID: rpId }, undefined)).toThrow(RelyingPartyConfigError);
  });

  it("refuses broken packaged settings instead of silently dropping passkeys", () => {
    expect(() => relyingParty({}, { keychainAccessGroup: "not a group" })).toThrow(
      RelyingPartyConfigError,
    );
  });
});
