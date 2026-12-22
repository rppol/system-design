#!/usr/bin/env bash
set -euo pipefail

# Rebuilds the Android WebView asset payload.
#
# Generates the question banks, mirrors the entire study repo (every Markdown
# section + the game SPA) into the APK's assets/www. Run before any Gradle
# assemble; the assets/ tree is gitignored and always regenerated.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$REPO_ROOT/src/main/java/com/rutik/systemdesign/"
DEST="$REPO_ROOT/android/app/src/main/assets/www"

echo "Repo root : $REPO_ROOT"
echo "Source    : $SRC"
echo "Dest      : $DEST"

# Banks and graphs are gitignored build artifacts, so a fresh clone has none.
# Generating them HERE (rather than expecting the caller to remember) is what
# stops a local build from shipping an APK whose reader works but whose entire
# quiz is empty.
bash "$REPO_ROOT/scripts/build_banks.sh"

# Draw the diagrams (game/diagrams/*.mmz and sizes/*.json). The app has no drawing engine.
# Shared with the Pages workflow, so both surfaces ship the same drawings.
echo "Drawing diagrams..."
bash "$REPO_ROOT/scripts/prerender_diagrams.sh"

# Recreate the payload from scratch so deleted content never lingers.
rm -rf "$DEST"
mkdir -p "$DEST"

# Repo tooling stays out of the distributable payload: python/shell scripts and
# hidden files (.impeccable/, .claude/, .gitignore) are dev-side only. Markdown
# content, the game SPA, and the .java LLD examples (reader-linkable) all ship.
# The three full icon packs only feed the diagram build.
rsync -a \
  --exclude='__pycache__' --exclude='*.pyc' \
  --exclude='*.py' --exclude='*.sh' --exclude='*.clip' --exclude='.*' \
  --exclude='/game/vendor/icons-logos.json' --exclude='/game/vendor/icons-simple-icons.json' --exclude='/game/vendor/icons-ph.json' \
  "$SRC" "$DEST/"

FILE_COUNT=$(find "$DEST" -type f | wc -l | tr -d ' ')
echo "OK: www files=$FILE_COUNT"
