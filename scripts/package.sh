#!/usr/bin/env bash
set -euo pipefail

WT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(cd "$(mktemp -d)" && pwd -P)"
PID=""
trap '[ -z "$PID" ] || kill "$PID" 2>/dev/null || true; rm -rf "$TMP"' EXIT
export RELAY_QUEUE_DIR="$TMP/relay/queue"

fail() { echo "FAIL: $*"; cat "$TMP/err" 2>/dev/null || true; exit 1; }

(cd "$WT/packages/relay" && pnpm pack --pack-destination "$TMP" >/dev/null)
npm install -g --prefix "$TMP/npm" --no-audit --no-fund "$TMP"/axkirillov-relay-*.tgz
RELAY="$TMP/npm/bin/relay"

PLUGIN="$("$RELAY" --plugin-dir)"
[ -f "$PLUGIN/skills/relay/SKILL.md" ] || fail "the installed plugin has no skills"
[ -f "$PLUGIN/.claude-plugin/plugin.json" ] || fail "the installed plugin has no manifest"

printf '# Cap\n\nRaise it to 250k.\n' >"$TMP/doc.md"
printf '# Cap\n\nFix the query instead.\n' >"$TMP/edited.md"
RELAY_NO_OPEN=1 "$RELAY" "$TMP/doc.md" >"$TMP/out" 2>"$TMP/err" &
PID=$!
URL=""
for _ in $(seq 1 100); do
  URL=$(grep -o 'http://127.0.0.1:[0-9]*/' "$TMP/err" | head -1 || true)
  [ -n "$URL" ] && break
  sleep 0.1
done
[ -n "$URL" ] || fail "the installed relay never started serving"
curl -sf "${URL}assets/relay.js" -o /dev/null || fail "the editor bundle is missing"
curl -sf "${URL}assets/mermaid.js" -o /dev/null || fail "the Mermaid bundle is missing"
curl -sf -X POST -H 'Content-Type: text/markdown' --data-binary @"$TMP/edited.md" "${URL}accept" >/dev/null || fail "accept was refused"
wait "$PID" || fail "relay exited $?"
PID=""
grep -q '^+Fix the query instead.' "$TMP/out" || fail "the diff did not come back"
echo "ok: the packed CLI installs, serves and returns a diff"
