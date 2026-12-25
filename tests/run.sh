#!/bin/bash
# Browser checks for Doodle Studio. Needs Playwright with Chromium. Not part of the app or its offline files.
#   tests/run.sh butterfly | autosave
# BASE is the version an installed tablet would be updating from.
cd "$(dirname "$0")" || exit 1
BASE=${BASE:-origin/main}; export OUT=${OUT:-$(mktemp -d)}; export OLD=$OUT/old; mkdir -p "$OLD"
git -C .. archive "$BASE" drawing-studio | tar x -C "$OLD" --strip-components=1 || exit 1
go(){ timeout 55 node "$@" > "$OUT/$(basename $1 .js)-$2-$3.txt" 2>&1; }
if [ "$1" = autosave ]; then
  P=; i=8841; for g in free learn color route honest blank; do go autosave.js $g $i & P="$P $!"; i=$((i+1)); done; wait $P
else
  for set in "original try skip" "spill parent update"; do P=; for g in $set; do for o in land port; do go butterfly.js $g $o & P="$P $!"; done; done; wait $P; done
fi
bad=0
for f in "$OUT"/*.txt; do echo "$(basename $f .txt): $(grep -c ^PASS $f) pass; $(tail -1 $f)"; grep -E "^FAIL|CRASH" $f; grep -q "ALL PASS" $f || bad=1; done
echo "screenshots and logs: $OUT"; exit $bad
