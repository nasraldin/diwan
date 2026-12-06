# DIW-930 · Production brand assets

The Design System Bloom now supplies the desktop renderer, platform package icons and developer artwork. See [the asset guide](brand/README.md) for file selection and regeneration.

Verified all 54 SVGs parse, contain outlined artwork and have no embedded bitmap or live text. The built renderer bundles the canonical full-color symbol, small symbol and favicon byte-for-byte. Verified all seven Windows ICO frames and the Linux PNG dimensions. The desktop and dependency build/test run passed all 16 Turbo tasks.

The full `pnpm verify` passed, including all 53 workspace build, lint, typecheck and test tasks. Re-rendering the binary assets produced identical files. Checked the application icon referenced by the macOS bundle, all seven icon frames embedded in Diwan.exe, all eight launcher PNGs inside the arm64 Debian package, and the Linux runtime window icon against the committed resources.

The Ubuntu desktop VM passed 32 Electron tests. The packaged-Linux case was skipped in the development run. Visually checked the Bloom in English and Arabic in both themes and refreshed 14 bilingual guide pairs from the VM captures.
