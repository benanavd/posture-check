#!/bin/bash
# Builds the Posture Check desktop app for a Mac (macOS 13 or later, Apple silicon or
# Intel) from a prebuilt Electron release. Needs nothing beyond what comes with macOS.
#   bash tools/build_desktop_mac.sh --install     build, install for this user and start it
#   bash tools/build_desktop_mac.sh --uninstall   remove the app and its settings
#   bash tools/build_desktop_mac.sh               only build, into build/mac
set -euo pipefail

VERSION=45.6.1
SHA_ARM64=dc75a922132e76691ab5fbbbd35c57faf0f584752ceb047cdb1cd207b3711eec   # from the release's SHASUMS256.txt
SHA_X64=038b5d278513e9044f99d6848cb6fbe1fdf86665fc6ac620e4f08e8956130352
NAME='Posture Check'
ID=com.posturecheck.desktop

die() { echo "Error: $*" >&2; exit 1; }
[ "$(uname -s)" = Darwin ] || die 'this script is for a Mac; on Windows use tools\build_desktop.ps1'
[ "$(id -u)" != 0 ] || die 'run this as yourself, without sudo'
case "${1:-}" in ''|--install|--uninstall) ;; *) die "unknown option $1" ;; esac

dest="$HOME/Applications/$NAME.app"
quit_app() {   # ask it to quit, and insist after 5 seconds
  pkill -f "$dest/Contents/MacOS/" || return 0
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    pgrep -f "$dest/Contents/MacOS/" >/dev/null || return 0
    sleep 0.5
  done
  pkill -9 -f "$dest/Contents/" || true
}

if [ "${1:-}" = --uninstall ]; then
  quit_app
  rm -rf "$dest" "$HOME/Library/Application Support/$NAME"
  rm -f "$HOME/Library/LaunchAgents/$ID.plist"
  tccutil reset Camera "$ID" >/dev/null 2>&1 || true
  echo "$NAME has been removed."
  exit 0
fi

major=$(sw_vers -productVersion | cut -d. -f1)
[ "$major" -ge 13 ] || die "macOS 13 or later is needed (this is $(sw_vers -productVersion)); use the web version instead"
# ask the hardware: uname says x86_64 when Terminal runs under Rosetta
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 1 ]; then arch=arm64 sha=$SHA_ARM64; else arch=x64 sha=$SHA_X64; fi

root=$(cd "$(dirname "$0")/.." && pwd)
cache="$root/build/cache"
out="$root/build/mac"
mkdir -p "$cache"

file="electron-v$VERSION-darwin-$arch.zip"
zip="$cache/$file"
sum() { shasum -a 256 "$1" | cut -d' ' -f1; }
if [ ! -f "$zip" ] || [ "$(sum "$zip")" != "$sha" ]; then
  echo "Downloading $file (about 120 MB)"
  curl -fL --progress-bar -o "$zip.part" "https://github.com/electron/electron/releases/download/v$VERSION/$file"
  got=$(sum "$zip.part")
  [ "$got" = "$sha" ] || { rm -f "$zip.part"; die "checksum mismatch for $file (got $got)"; }
  mv -f "$zip.part" "$zip"
fi

echo "Building $out/$NAME.app"
rm -rf "$out"
mkdir -p "$out"
ditto -x -k "$zip" "$out/unpacked"
app="$out/$NAME.app"
mv "$out/unpacked/Electron.app" "$app"
rm -rf "$out/unpacked"

res="$app/Contents/Resources"
rm -f "$res/default_app.asar" "$res/electron.icns"
mkdir "$res/app"
cp "$root/index.html" "$root/voices.js" "$res/app/"
for f in main.js mac.js photos.js preload.js package.json icon.png trayTemplate.png trayTemplate@2x.png; do cp "$root/desktop/$f" "$res/app/"; done
cp "$root/desktop/icon.icns" "$res/icon.icns"

plist="$app/Contents/Info.plist"
ver=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$root/desktop/package.json")
put() { plutil -replace "$1" "$2" "$3" "$plist"; }
put CFBundleName -string "$NAME"
put CFBundleDisplayName -string "$NAME"
put CFBundleIdentifier -string "$ID"
put CFBundleIconFile -string icon.icns
put CFBundleShortVersionString -string "$ver"
put CFBundleVersion -string "$ver"
put LSApplicationCategoryType -string public.app-category.healthcare-fitness
put LSAppNapIsDisabled -bool YES   # reminders must keep time while the window is hidden
put NSCameraUsageDescription -string 'Posture Check watches your posture. The video never leaves this Mac.'
plutil -remove ElectronAsarIntegrity "$plist"   # described default_app.asar, removed above

# Changing the app broke its signature, and a Mac won't run it without one. This signs it
# for local use; no Apple developer account is involved.
xattr -cr "$app"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
echo "Built: $app"

[ "${1:-}" = --install ] || exit 0

quit_app
mkdir -p "$HOME/Applications"
rm -rf "$dest"
ditto "$app" "$dest"
# macOS ties camera permission to the exact build, so forget the old answer: it asks again.
tccutil reset Camera "$ID" >/dev/null 2>&1 || true
echo "Installed to $dest"
open "$dest"
