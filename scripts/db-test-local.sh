#!/usr/bin/env bash
# Run migrations + seed + pgTAP tests against a throwaway local Postgres (no Docker).
# Requires: Postgres 15+ server binaries and pgTAP installed. Normally use `pnpm db:test`
# (Supabase CLI + Docker) instead; this is for environments without Docker.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v pg_ctl 2>/dev/null || ls /usr/lib/postgresql/*/bin/pg_ctl | tail -1)")}"
DATA="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
cleanup() { "$PGBIN/pg_ctl" -D "$DATA" -m fast stop >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

"$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp -c listen_addresses=''" -w start >/dev/null
PSQL=(psql -h /tmp -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -f "$ROOT/backend/tests/support/supabase_stub.sql" >/dev/null
for f in "$ROOT"/backend/supabase/migrations/*.sql; do
  echo "migrate  $(basename "$f")"
  "${PSQL[@]}" -f "$f" >/dev/null
done
"${PSQL[@]}" -c 'create extension if not exists pgtap with schema extensions;' >/dev/null

if [[ "${WITH_SEED:-1}" == "1" ]]; then
  echo "seed     seed.sql"
  "${PSQL[@]}" -f "$ROOT/backend/supabase/seed.sql" >/dev/null
fi

fail=0
for t in "$ROOT"/backend/supabase/tests/*.test.sql; do
  out="$("${PSQL[@]}" -t -A -c 'set search_path = public, extensions' -f "$t" 2>&1)" || { echo "$out"; fail=1; continue; }
  if grep -qE '^not ok|# Looks like|ERROR' <<<"$out"; then
    echo "FAIL     $(basename "$t")"; echo "$out" | grep -vE '^ok ' ; fail=1
  else
    echo "ok       $(basename "$t") ($(grep -c '^ok ' <<<"$out") assertions)"
  fi
done
exit $fail
