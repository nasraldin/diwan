/**
 * Passkeys in a build the owner signs (ADR-0014 RP ID, docs/14 §3). WebAuthn in Electron needs,
 * besides the page origin under the RP ID (src/main/relying-party.ts):
 * - **Touch ID** (Secure Enclave, device-bound): the `keychain-access-groups` entitlement
 *   uses the established group even when the bundle ID changes, so Touch ID still finds
 *   existing credentials. The same group is passed to `app.configureWebAuthn({ touchID })`.
 * - **platform passkeys** (iCloud Keychain, synced; optional): Associated Domains
 *   `webcredentials:<rpId>`, an `apple-app-site-association` on the RP ID's domain listing
 *   `<TEAM_ID>.<bundle id>`, and `platformPasskeys: true`.
 * Both are provisioning-profile backed: the app needs `com.apple.application-identifier`, the
 * team identifier and an embedded provisioning profile for that App ID, and a Developer ID (or
 * development) signature. An ad-hoc build cannot have them, so this is all or nothing: the
 * variables below together, or none (a build without passkeys, password and recovery codes
 * only). Used by electron-builder.config.mjs; not part of the app.
 */

import { brand } from "@diwan/contracts/brand";

export interface PasskeyBuild {
  rpId: string;
  teamId: string;
  appId: string;
  /** Path of the `.provisionprofile` for the App ID with Associated Domains. */
  provisioningProfile: string;
  keychainAccessGroup: string;
  platformPasskeys: boolean;
  /** `?mode=developer`: macOS fetches the AASA from the domain, for development-signed builds. */
  developerMode: boolean;
}

export class PasskeyBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PasskeyBuildError";
  }
}

const RP_ID =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * The passkey settings of this build from the environment: `APP_RP_ID`, `APP_TEAM_ID`,
 * `APP_PROVISIONING_PROFILE` (all three, with `CSC_NAME`), and optionally
 * `APP_PLATFORM_PASSKEYS=1` and `APP_ASSOCIATED_DOMAINS_DEVELOPER=1`. Null when none is set.
 */
export function passkeyBuild(
  env: Readonly<Record<string, string | undefined>>,
): PasskeyBuild | null {
  const rpId = env["APP_RP_ID"] ?? "";
  const teamId = env["APP_TEAM_ID"] ?? "";
  const provisioningProfile = env["APP_PROVISIONING_PROFILE"] ?? "";
  const given = [rpId, teamId, provisioningProfile].filter((value) => value !== "").length;
  if (given === 0) return null;
  if (given !== 3) {
    throw new PasskeyBuildError(
      "Passkeys need APP_RP_ID, APP_TEAM_ID and APP_PROVISIONING_PROFILE together",
    );
  }
  if (!(env["CSC_NAME"] ?? "")) {
    throw new PasskeyBuildError(
      "Passkeys need a signed build: set CSC_NAME (an ad-hoc build cannot)",
    );
  }
  if (!RP_ID.test(rpId)) {
    throw new PasskeyBuildError(
      "APP_RP_ID must be a bare lower-case host name, like diwan.example.com",
    );
  }
  if (!/^[A-Z0-9]{10}$/.test(teamId)) {
    throw new PasskeyBuildError("APP_TEAM_ID must be the 10-character Apple Team ID");
  }
  if (!provisioningProfile.endsWith(".provisionprofile")) {
    throw new PasskeyBuildError("APP_PROVISIONING_PROFILE must be a .provisionprofile file");
  }
  return {
    rpId,
    teamId,
    appId: brand.appId,
    provisioningProfile,
    keychainAccessGroup: `${teamId}.${brand.touchIdKeychainGroupSuffix}`,
    platformPasskeys: env["APP_PLATFORM_PASSKEYS"] === "1",
    developerMode: env["APP_ASSOCIATED_DOMAINS_DEVELOPER"] === "1",
  };
}

const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The app bundle's entitlements: JIT (as `jit.plist`) plus what passkeys need. */
export function appEntitlementsPlist(build: PasskeyBuild): string {
  const domain = `webcredentials:${build.rpId}${build.developerMode ? "?mode=developer" : ""}`;
  const appIdentifier = `${build.teamId}.${build.appId}`;
  const entries = [
    "    <key>com.apple.security.cs.allow-jit</key>\n    <true/>",
    `    <key>com.apple.application-identifier</key>\n    <string>${escapeXml(appIdentifier)}</string>`,
    `    <key>com.apple.developer.team-identifier</key>\n    <string>${escapeXml(build.teamId)}</string>`,
    `    <key>keychain-access-groups</key>\n    <array>\n      <string>${escapeXml(build.keychainAccessGroup)}</string>\n    </array>`,
    ...(build.platformPasskeys
      ? [
          `    <key>com.apple.developer.associated-domains</key>\n    <array>\n      <string>${escapeXml(domain)}</string>\n    </array>`,
        ]
      : []),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    "  <dict>",
    ...entries,
    "  </dict>",
    "</plist>",
    "",
  ].join("\n");
}

/** What the app reads at start (`passkeys` in its package.json; src/main/relying-party.ts). */
export function packagedPasskeys(build: PasskeyBuild | null): {
  rpId: string | null;
  keychainAccessGroup: string | null;
  platformPasskeys: boolean;
} {
  return build === null
    ? { rpId: null, keychainAccessGroup: null, platformPasskeys: false }
    : {
        rpId: build.rpId,
        keychainAccessGroup: build.keychainAccessGroup,
        platformPasskeys: build.platformPasskeys,
      };
}

/**
 * The application bundle itself, not a helper app inside it: a path ending in `.app` with no
 * other `.app/` before it (a helper is `<X>.app/Contents/Frameworks/<Y>.app`). Judged inside the
 * bundle, so an output folder named `Contents` does not change the answer.
 */
export const isMainApp = (file: string): boolean =>
  file.endsWith(".app") && !file.slice(0, -".app".length).includes(".app/");

/** The `apple-app-site-association` the owner serves at `https://<rpId>/.well-known/`. */
export function appSiteAssociation(build: PasskeyBuild): string {
  const appIdentifier = `${build.teamId}.${build.appId}`;
  return `${JSON.stringify({ webcredentials: { apps: [appIdentifier] } }, null, 2)}\n`;
}
