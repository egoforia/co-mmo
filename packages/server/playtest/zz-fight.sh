#!/bin/bash
# Scratch: the big fight measured several ways. Never merged.
cd "$(dirname "$0")/../../.."; O=/tmp/perf-fight; mkdir -p $O
one() { echo "== $1 load $(cut -d' ' -f1-3 /proc/loadavg)"; shift_name=$1; shift; env -u GEMINI_API_KEY -u ELEVENLABS_API_KEY -u REPLICATE_API_TOKEN -u GITHUB_ISSUES_TOKEN -u DATABASE_URL -u REDIS_URL OUT=$O/$shift_name MS=4000 "$@" npx vitest run -c vitest.playtest.config.ts --silent=false packages/server/playtest/zz-fight.play.ts > $O/$shift_name.log 2>&1; grep -v '^$' $O/$shift_name.log | grep -v '^stdout' | cut -c1-2500; node packages/server/playtest/zz-top.mjs $O/$shift_name-profiled.cpuprofile 45 90; }
git fetch -q origin +claude/fight-build-1798495-d:refs/remotes/origin/claude/fight-build-1798495-d +claude/fight-build-1798495-e:refs/remotes/origin/claude/fight-build-1798495-e
build() { git checkout -q $1 -- packages/client/src && (cd packages/client && npx vite build --minify false | tail -1); }
export SETTLE=95000 ROUNDS=1 ONLY=base,base,base
for n in 1 2; do for v in d e; do
  build origin/claude/fight-build-1798495-$v; one build-$v-$n A=1; one build-$v-woods-$n AT_REGION=woods
done; done
