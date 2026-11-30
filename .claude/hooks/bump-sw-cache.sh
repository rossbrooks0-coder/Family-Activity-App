#!/usr/bin/env bash
# Bumps the offline-copy version in sw.js (little-explorers-vNN) once per change,
# so phones pick up the new app. Runs after edits; does nothing if app files are
# unchanged since the last commit or the version has already been bumped.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
[ -f sw.js ] || exit 0

# Files that aren't part of the app itself don't need a new offline copy
ignore=(':(exclude)sw.js' ':(exclude)CLAUDE.md' ':(exclude)README.md' ':(exclude).claude')
changed=$(git diff --name-only HEAD -- . "${ignore[@]}")
untracked=$(git ls-files --others --exclude-standard -- . "${ignore[@]}")
[ -z "$changed$untracked" ] && exit 0

committed=$(git show HEAD:sw.js 2>/dev/null | grep -o 'little-explorers-v[0-9]*' | head -1)
current=$(grep -o 'little-explorers-v[0-9]*' sw.js | head -1)
[ -z "$current" ] && exit 0
[ "$committed" != "$current" ] && exit 0 # already bumped for this change

n=${current##*-v}
next=$((n + 1))
perl -pi -e "s/little-explorers-v$n\b/little-explorers-v$next/" sw.js
echo "Offline copy bumped to little-explorers-v$next"
