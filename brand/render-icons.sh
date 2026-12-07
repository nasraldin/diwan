#!/usr/bin/env bash
# Render the checked-in platform resources from the Design System SVGs on macOS.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p desktop/{macos,windows,linux} "$work/icon.iconset" ../apps/desktop/build/appx

render() {
  rsvg-convert --width "$2" --height "$2" "svg/diwan-$1.svg" --output "$3"
}
for size in 16 32 64 180 512 1024; do
  render app-icon "$size" "png/diwan-app-icon-$size.png"
done
for size in 64 128 256 512; do
  render symbol-color "$size" "png/diwan-symbol-color-$size.png"
done
for size in 16 32 64; do
  render symbol-small "$size" "png/diwan-symbol-small-$size.png"
done
for tone in ink white; do
  for size in 64 512; do
    render "symbol-mono-$tone" "$size" "png/diwan-symbol-mono-$tone-$size.png"
  done
done
for locale in en ar; do
  for theme in light dark; do
    stem="diwan-lockup-$locale-on-$theme"
    rsvg-convert --zoom 4 "svg/$stem.svg" --output "png/$stem@4x.png"
  done
done
for size in 16 32 128 256 512; do
  render app-icon-macos "$size" "$work/icon.iconset/icon_${size}x${size}.png"
  render app-icon-macos "$((2 * size))" "$work/icon.iconset/icon_${size}x${size}@2x.png"
done
iconutil -c icns "$work/icon.iconset" -o desktop/macos/icon.icns
frames=()
for size in 16 24 32 48 64 128 256; do
  render app-icon-windows "$size" "$work/$size.png"
  frames+=("$work/$size.png")
done
magick "${frames[@]}" desktop/windows/icon.ico
for size in 16 24 32 48 64 128 256 512; do
  render app-icon-linux "$size" "desktop/linux/${size}x${size}.png"
done
tiles=../apps/desktop/build/appx
render app-icon-windows 50 "$tiles/StoreLogo.png"
render app-icon-windows 44 "$tiles/Square44x44Logo.png"
render app-icon-windows 150 "$tiles/Square150x150Logo.png"
magick "$tiles/Square150x150Logo.png" -background none -gravity center -extent 310x150 -strip "$tiles/Wide310x150Logo.png"
