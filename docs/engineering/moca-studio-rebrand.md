# Moca Studio rebrand

The product is **Moca Studio** in English and **موكا استوديو** in Arabic. The desktop bundle
identifier is `com.nasraldin.mocastudio`. Desktop installers use `moca` as their filename
prefix. The renderer and the package builder read the brand from
[`packages/contracts/src/brand.json`](../../packages/contracts/src/brand.json). The English and
Arabic catalogs interpolate the localized name. [Brand assets](../../brand/README.md) include
the wordmarks in both languages.

Internal TypeScript packages use `@repo/*`, CSS custom properties use `--ds-*`, and deployment
variables use `APP_*`. Use the current [environment example](../../.env.example) when setting
up a new installation. The published UI name does not determine the code package or CSS names.

The desktop app uses a fresh Moca Studio data folder. Its development WebAuthn relying party is
`moca.localhost`. Development passkeys from the former relying party work only in the former
app. Release signing still needs the maintainer's provisioning profile and an associated domain
for the configured relying party. The [release workflow](../../.github/workflows/release.yml)
accepts `APP_BUNDLE_ID` only when it matches the brand configuration. Existing Compose volumes and
backups remain with the original project and database name.

Existing GitHub URLs and DIW task IDs identify real records. Historical designs, accepted
decisions, and database migrations retain their original wording. The recovery-code key
derivation label is part of how existing recovery codes are validated and stays stable.
