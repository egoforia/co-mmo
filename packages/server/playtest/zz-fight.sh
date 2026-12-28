#!/bin/bash
# Scratch: the big fight measured several ways. Never merged.
cd "$(dirname "$0")/../../.."; O=/tmp/perf-fight; mkdir -p $O
one() { echo "== $1 load $(cut -d' ' -f1-3 /proc/loadavg)"; shift_name=$1; shift; env -u GEMINI_API_KEY -u ELEVENLABS_API_KEY -u REPLICATE_API_TOKEN -u GITHUB_ISSUES_TOKEN -u DATABASE_URL -u REDIS_URL OUT=$O/$shift_name MS=4000 "$@" npx vitest run -c vitest.playtest.config.ts --silent=false packages/server/playtest/zz-fight.play.ts > $O/$shift_name.log 2>&1; grep -v '^$' $O/$shift_name.log | grep -v '^stdout' | cut -c1-2500; node packages/server/playtest/zz-top.mjs $O/$shift_name-profiled.cpuprofile 45 90; }
git fetch -q origin main claude/water-in-view-179849161929844
build() { git checkout -q $1 -- packages/client/src && (cd packages/client && npx vite build --minify false | tail -1); }
export SETTLE=95000 ROUNDS=1 ONLY=base,base,base
for r in 1 2 3; do
  build origin/main; one water-old-$r A=1 | grep -v '%'
  build origin/claude/water-in-view-179849161929844; one water-new-$r A=1 | grep -v '%'
done
