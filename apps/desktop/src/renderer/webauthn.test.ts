import { afterEach, describe, expect, it, vi } from "vitest";

import {
  base64UrlToBytes,
  bytesToBase64Url,
  createPasskey,
  creationOptions,
  getPasskey,
  requestOptions,
} from "./webauthn.js";

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

function credential(response: Record<string, unknown>) {
  return {
    id: "AQID",
    rawId: bytes(1, 2, 3),
    type: "public-key",
    authenticatorAttachment: "platform",
    getClientExtensionResults: () => ({ credProps: { rk: true } }),
    response: { clientDataJSON: bytes(123, 125), ...response },
  };
}

function stubCredentials(methods: { create?: unknown; get?: unknown }) {
  vi.stubGlobal("navigator", { credentials: methods });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("base64url", () => {
  it("round-trips bytes without padding", () => {
    for (const value of [[], [0], [251, 255], [1, 2, 3, 4, 5]]) {
      const encoded = bytesToBase64Url(new Uint8Array(value));
      expect(encoded).not.toMatch(/[+/=]/);
      expect([...base64UrlToBytes(encoded)]).toEqual(value);
    }
  });
});

describe("options from the server's WebAuthn JSON", () => {
  it("decodes the challenge, the user id and the credential ids", () => {
    const options = creationOptions({
      challenge: "AQID",
      rp: { name: "Moca Studio", id: "moca.localhost" },
      user: { id: "BAU", name: "nasr@example.com", displayName: "Nasr Aldin" },
      pubKeyCredParams: [{ alg: -7, type: "public-key" }],
      excludeCredentials: [{ id: "Bgc", type: "public-key", transports: ["internal"] }],
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    expect([...new Uint8Array(options.challenge as ArrayBuffer)]).toEqual([1, 2, 3]);
    expect([...new Uint8Array(options.user.id as ArrayBuffer)]).toEqual([4, 5]);
    expect(options.excludeCredentials?.[0]?.transports).toEqual(["internal"]);
    expect(options.rp.id).toBe("moca.localhost");
    const request = requestOptions({ challenge: "AQID", rpId: "moca.localhost" });
    expect(request.allowCredentials).toBeUndefined();
    expect(request.rpId).toBe("moca.localhost");
  });
});

describe("createPasskey", () => {
  it("returns the new passkey as WebAuthn JSON", async () => {
    stubCredentials({
      create: () =>
        Promise.resolve(
          credential({ attestationObject: bytes(9), getTransports: () => ["internal", "hybrid"] }),
        ),
    });
    const result = await createPasskey({
      challenge: "AQID",
      rp: { name: "Moca Studio" },
      user: { id: "BAU", name: "n", displayName: "N" },
      pubKeyCredParams: [{ alg: -7, type: "public-key" }],
    });
    expect(result).toEqual({
      ok: true,
      value: {
        id: "AQID",
        rawId: "AQID",
        type: "public-key",
        authenticatorAttachment: "platform",
        clientExtensionResults: { credProps: { rk: true } },
        response: {
          clientDataJSON: "e30",
          attestationObject: "CQ",
          transports: ["internal", "hybrid"],
        },
      },
    });
  });

  it.each([
    ["NotAllowedError", "cancelled"],
    ["AbortError", "cancelled"],
    ["InvalidStateError", "exists"],
    ["NotSupportedError", "unavailable"],
    ["SecurityError", "unavailable"],
    ["UnknownError", "failed"],
  ])("maps %s to %s", async (name, failure) => {
    stubCredentials({ create: () => Promise.reject(new DOMException("x", name)) });
    const result = await createPasskey({
      challenge: "AQID",
      rp: { name: "Moca Studio" },
      user: { id: "BAU", name: "n", displayName: "N" },
      pubKeyCredParams: [{ alg: -7, type: "public-key" }],
    });
    expect(result).toEqual({ ok: false, failure });
  });
});

describe("getPasskey", () => {
  it("returns the assertion as WebAuthn JSON, with the user handle when there is one", async () => {
    stubCredentials({
      get: () =>
        Promise.resolve(
          credential({ authenticatorData: bytes(1), signature: bytes(2), userHandle: bytes(3) }),
        ),
    });
    const result = await getPasskey({ challenge: "AQID" });
    expect(result.ok && result.value.response).toEqual({
      clientDataJSON: "e30",
      authenticatorData: "AQ",
      signature: "Ag",
      userHandle: "Aw",
    });
  });

  it("is a failure when nothing comes back", async () => {
    stubCredentials({ get: () => Promise.resolve(null) });
    expect(await getPasskey({ challenge: "AQID" })).toEqual({ ok: false, failure: "failed" });
  });
});
