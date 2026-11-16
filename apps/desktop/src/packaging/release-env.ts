/**
 * The values a release build takes from the release workflow (DIW-927). Their names are generic:
 * the product's name lives in one place (ADR-0022), so nothing here carries it. The passkey values
 * are handed on under the names `passkeyBuild` reads today. A release (`RELEASE=1`) must be signed
 * and notarised; a local build needs neither. Used by electron-builder.config.mjs; not part of
 * the app.
 */

export interface ReleaseEnv {
  /** The bundle ID, when the release gives one (`APP_BUNDLE_ID`). */
  appId: string | undefined;
  /** Notarise: the App Store Connect API key, its ID and its issuer are all set. */
  notarize: boolean;
  /** The passkey values, under the environment names `passkeyBuild` reads. */
  passkeys: Record<string, string>;
}

const PASSKEY_NAMES: Record<string, string> = {
  PASSKEY_RP_ID: "DIWAN_RP_ID",
  APPLE_TEAM_ID: "DIWAN_TEAM_ID",
  MACOS_PROVISIONING_PROFILE: "DIWAN_PROVISIONING_PROFILE",
};

export function releaseEnv(env: NodeJS.ProcessEnv): ReleaseEnv {
  const set = (name: string) => (env[name] ?? "") !== "";
  const notarize = ["APPLE_API_KEY", "APPLE_API_KEY_ID", "APPLE_API_ISSUER"].every(set);
  if (env["RELEASE"] === "1") {
    if (!set("CSC_LINK") || !set("CSC_NAME")) {
      throw new Error("a release must be signed: CSC_LINK and CSC_NAME are missing");
    }
    if (!notarize) {
      throw new Error(
        "a release must be notarised: APPLE_API_KEY, APPLE_API_KEY_ID and APPLE_API_ISSUER are missing",
      );
    }
  }
  // All three or none: the team ID is set for signing anyway, and passkeyBuild refuses a part.
  const passkeys: Record<string, string> = {};
  if (Object.keys(PASSKEY_NAMES).every(set)) {
    for (const [from, to] of Object.entries(PASSKEY_NAMES)) passkeys[to] = env[from] ?? "";
  }
  return { appId: set("APP_BUNDLE_ID") ? env["APP_BUNDLE_ID"] : undefined, notarize, passkeys };
}
