# PR #142 review follow-up

- DIW-921. The Compose startup check reports old deployment setting names without reporting their values. The upgrade guide requires rebuilding the server image after changing the settings.
- DIW-922. The Windows installer keeps its previous upgrade GUID. Signed macOS builds keep the existing Touch ID group while using the new bundle ID. The new provisioning profile must authorize that group.
- DIW-923. Both brand references in the Arabic Keychain recovery message use the localized brand.
- GitHub accepted all five inline comments. It blocked a formal change request from the pull request author.
- Local evidence includes the Compose configuration and startup guard with a legacy backup path, 34 desktop tests, 11,190 localization tests, and a comparison of the pinned Windows installer GUID with the previous one.
- `pnpm verify` passed on the official Node build, including all 53 workspace tasks. The macOS E2E guest timed out during boot. A full Compose upgrade, a Windows installer upgrade and a signed macOS upgrade still need end-to-end evidence.
