#!/usr/bin/env bash
# Antikit installer for macOS (not tested on a Mac yet, see README).
#
#   curl -fsSL https://raw.githubusercontent.com/Bxldia/antikit/main/install.sh | bash
#
# What it does (nothing else):
#   - copies the panel to ~/Library/Application Support/Adobe/CEP/extensions/antikit
#   - allows unsigned panels for your user (com.adobe.CSXS.9 to .16, PlayerDebugMode = 1)
set -euo pipefail

OWNER="Bxldia"
REPO="antikit"
BRANCH="main"
LAV=$'\033[38;5;183m'; GRN=$'\033[32m'; DIM=$'\033[2m'; RST=$'\033[0m'

printf '\n%s  Antikit%s  %sthe free project toolkit for After Effects%s\n\n' "$LAV" "$RST" "$DIM" "$RST"

SOURCE=""
TMP=""
SCRIPT_PATH="${BASH_SOURCE[0]:-}"
if [ -n "$SCRIPT_PATH" ] && [ -f "$SCRIPT_PATH" ]; then
  HERE="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
  if [ -f "$HERE/extension/CSXS/manifest.xml" ]; then SOURCE="$HERE/extension"; fi
fi

if [ -z "$SOURCE" ]; then
  printf '%s  >%s Downloading Antikit from github.com/%s/%s ...\n' "$LAV" "$RST" "$OWNER" "$REPO"
  TMP="$(mktemp -d)"
  curl -fsSL "https://github.com/$OWNER/$REPO/archive/refs/heads/$BRANCH.zip" -o "$TMP/antikit.zip"
  unzip -q "$TMP/antikit.zip" -d "$TMP"
  SOURCE="$TMP/$REPO-$BRANCH/extension"
  if [ ! -f "$SOURCE/CSXS/manifest.xml" ]; then echo "The download doesn't contain the Antikit panel." >&2; exit 1; fi
fi

TARGET="$HOME/Library/Application Support/Adobe/CEP/extensions/antikit"
printf '%s  >%s Installing to %s\n' "$LAV" "$RST" "$TARGET"
rm -rf "$TARGET"
mkdir -p "$TARGET"
cp -R "$SOURCE/." "$TARGET/"
xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null || true
printf '%s  +%s Panel copied\n' "$GRN" "$RST"

for v in 9 10 11 12 13 14 15 16; do
  defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1
done
printf '%s  +%s Unsigned panels allowed for your user (CSXS 9 to 16)\n' "$GRN" "$RST"

[ -n "$TMP" ] && rm -rf "$TMP"

printf '\n%s  Antikit is installed.%s\n' "$LAV" "$RST"
printf '  Restart After Effects, then: Window > Extensions > Antikit\n'
printf '%s  If the panel stays empty, log out and back in once (macOS caches the setting).%s\n\n' "$DIM" "$RST"
