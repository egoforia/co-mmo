#!/bin/bash
# Scratch: the Sanctum alone, before (a4aff06b) and after (main) the fight changes. Never merged.
cd "$(dirname "$0")/../../.."; O=/tmp/perf-sanctum; mkdir -p $O
MAIN=dee9296e; OLD=a4aff06b
for v in ${ORDER:-new old}; do
  [ $v = new ] && c=$MAIN || c=$OLD
  rm -rf packages/client/src && git checkout -q $c -- packages/client/src && (cd packages/client && npx vite build --minify false | tail -1) || exit 1
  echo "== $v load $(cut -d' ' -f1-3 /proc/loadavg)"
  env -u GEMINI_API_KEY -u ELEVENLABS_API_KEY -u REPLICATE_API_TOKEN -u GITHUB_ISSUES_TOKEN -u DATABASE_URL -u REDIS_URL OUT=$O/$v npx vitest run -c vitest.playtest.config.ts --silent=false packages/server/playtest/zz-sanctum.play.ts > $O/$v.log 2>&1
  grep -E '^---|Error|FAIL|passed|failed' $O/$v.log | cut -c1-600
  for p in early late; do echo "-- $p"; node packages/server/playtest/zz-top.mjs $O/$v-$p.cpuprofile 14 40; done
done
