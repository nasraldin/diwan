# Dependency alert 17

The desktop packaging graph now resolves glob 14.0.7. ASAR 4.3.4 uses the current glob API. The Windows target is NSIS on x64 and arm64, so the Squirrel-only installer and its old rimraf/glob chain are omitted. Both exclusions and archive paths continue to be checked by the existing desktop packaging tests.

A frozen pnpm install passed. The full pnpm audit reported zero findings. Verify the release package, local pnpm verify and CI on the branch. Dependabot closes the alert after GitHub processes the merged lockfile.
