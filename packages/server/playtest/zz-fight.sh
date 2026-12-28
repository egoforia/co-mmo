#!/bin/bash
# Scratch: the big fight measured several ways. Never merged.
cd "$(dirname "$0")/../../.."; O=/tmp/perf-fight; mkdir -p $O
(cd packages/client && npx vite build --minify false | tail -1)
one() { echo "== $1 load $(cut -d' ' -f1-3 /proc/loadavg)"; shift_name=$1; shift; env -u GEMINI_API_KEY -u ELEVENLABS_API_KEY -u REPLICATE_API_TOKEN -u GITHUB_ISSUES_TOKEN -u DATABASE_URL -u REDIS_URL OUT=$O/$shift_name MS=4000 "$@" npx vitest run -c vitest.playtest.config.ts --silent=false packages/server/playtest/zz-fight.play.ts > $O/$shift_name.log 2>&1; grep -v '^$' $O/$shift_name.log | grep -v '^stdout' | cut -c1-2500; node packages/server/playtest/zz-top.mjs $O/$shift_name-profiled.cpuprofile 45 90; }
R=no-cull-step+no-shade-sort+lamps0
L=base,$R,$R+sharp75,$R+no-scenery+no-shadows,$R+no-scenery+no-shadows+sharp75,sharp75,base
one goal-frost NOWATER=1 ROUNDS=2 ONLY=$L
one goal-woods NOWATER=1 ROUNDS=2 ONLY=$L AT_REGION=woods
