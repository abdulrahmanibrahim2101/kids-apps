#!/bin/bash
# Browser checks for Doodle Studio. Needs Node and Playwright with Chromium. Not part of the app or its offline files.
# Run all three groups before asking for a review.
#   tests/run.sh butterfly | autosave | leaks | duo | service | phone | trial | atelier
# BASE is the version an installed tablet would be updating from.
cd "$(dirname "$0")" || exit 1
BASE=${BASE:-origin/main}; export OUT=${OUT:-$(mktemp -d)}; export OLD=$OUT/old; mkdir -p "$OLD"
git -C .. archive "$BASE" drawing-studio | tar x -C "$OLD" --strip-components=1 || exit 1
go(){ timeout 110 node "$@" > "$OUT/$(basename $1 .js)-$2-$3.txt" 2>&1; }
if [ "$1" = autosave ]; then
  P=; i=8841; for g in free learn color route honest keep blank; do go autosave.js $g $i & P="$P $!"; i=$((i+1)); done; wait $P
elif [ "$1" = duo ]; then
  P=; for g in order rough rules; do go duo.js $g x & P="$P $!"; done; wait $P
elif [ "$1" = service ]; then
  go service.js all x
elif [ "$1" = phone ]; then
  P=; for z in "384 824" "824 384" "360 640" "640 360" "412 915" "915 412"; do go phone.js $z & P="$P $!"; done; wait $P
elif [ "$1" = trial ]; then
  P=; for g in flow refuse edge slow; do go trial.js $g x & P="$P $!"; done; wait $P
elif [ "$1" = atelier ]; then
  P=; for g in paint page keep door layers reopen hand color brushes light fine speed panel; do go atelier.js $g x & P="$P $!"; done; wait $P
elif [ "$1" = leaks ]; then
  P=; for g in pages finish; do for o in land port; do go leaks.js $g $o & P="$P $!"; done; done; wait $P
else
  for set in "original try skip" "spill parent update" "help"; do P=; for g in $set; do for o in land port; do go butterfly.js $g $o & P="$P $!"; done; done; wait $P; done
fi
bad=0
for f in "$OUT"/*.txt; do echo "$(basename $f .txt): $(grep -c ^PASS $f) pass; $(tail -1 $f)"; grep -E "^FAIL|CRASH" $f; grep -q "ALL PASS" $f || bad=1; done
echo "screenshots and logs: $OUT"; exit $bad
