#!/usr/bin/env bash
# Backup → restore drill. Proves a logical backup of the database can be restored and is
# complete: every public table's row count, money totals, RLS, policies and functions match.
#
#   SOURCE_DB_URL=postgresql://postgres@127.0.0.1:54340/postgres scripts/restore-drill.sh
#
# Production backups (.github/workflows/backup.yml) are made with `supabase db dump`
# (roles.sql, schema.sql, data.sql). This drill makes the equivalent dump with pg_dump and
# restores it the way Supabase documents for a fresh project:
#   psql -f roles.sql -f schema.sql -c 'SET session_replication_role = replica' -f data.sql
# into a throwaway Postgres that already has Supabase's auth/storage schemas (like a new
# project). See docs/runbook.md → "Restore a backup".
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${SOURCE_DB_URL:-postgresql://postgres@127.0.0.1:54340/postgres}"
PGBIN="${PGBIN:-$(dirname "$(command -v pg_ctl 2>/dev/null || ls /usr/lib/postgresql/*/bin/pg_ctl | tail -1)")}"
WORK="$(mktemp -d)"
DATA="$WORK/pg"
PORT="${PGPORT_DRILL:-54331}"
cleanup() { "$PGBIN/pg_ctl" -D "$DATA" -m fast stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

echo "1/4 dump      $SRC"

# (-t overrides -n in pg_dump, so public data and the Supabase-owned rows are dumped separately)
"$PGBIN/pg_dump" "$SRC" --data-only --no-owner --schema=public -f "$WORK/data.sql"
"$PGBIN/pg_dump" "$SRC" --data-only --no-owner --table=auth.users --table=storage.buckets --table=storage.objects -f "$WORK/data_platform.sql"
# schema with its grants (ACLs), so anon/authenticated privileges come back exactly
"$PGBIN/pg_dump" "$SRC" --schema=public --schema-only --no-owner -f "$WORK/schema_acl.sql"
ls -la "$WORK"/*.sql | awk '{print "     " $5 " bytes  " $9}'

echo "2/4 restore   into a fresh Postgres on :$PORT (with Supabase base schemas)"
"$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp -c listen_addresses=''" -w start >/dev/null
DST=(psql -h /tmp -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${DST[@]}" -f "$ROOT/backend/tests/support/supabase_stub.sql" >/dev/null
# A new Supabase project already has auth/storage as GoTrue/Storage define them: copy the
# source's definitions (structure only) so the platform rows restore into matching tables.
"$PGBIN/pg_dump" "$SRC" --schema-only --schema=auth --schema=storage --no-owner --no-privileges -f "$WORK/platform_schema.sql"
"${DST[@]}" -c "drop schema auth cascade; drop schema storage cascade;" >/dev/null 2>&1
"${DST[@]}" -v ON_ERROR_STOP=0 -f "$WORK/platform_schema.sql" >/dev/null 2>&1 || true
# same extensions as the source (a Supabase project can enable them from the dashboard)
psql "$SRC" -X -A -t -q -c "select format('create schema if not exists %I; create extension if not exists %I with schema %I;', n.nspname, e.extname, n.nspname)
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname not in ('plpgsql', 'pgtap')" > "$WORK/extensions.sql"
"${DST[@]}" -f "$WORK/extensions.sql" >/dev/null 2>&1
# public already exists in a new database; the dump re-creates it
"${DST[@]}" -c "drop schema public cascade;" >/dev/null
"${DST[@]}" -f "$WORK/schema_acl.sql" >/dev/null
"${DST[@]}" --single-transaction -c 'set session_replication_role = replica' -f "$WORK/data_platform.sql" -f "$WORK/data.sql" >/dev/null

echo "3/4 verify"
src_q() { psql "$SRC" -X -A -t -q -c "$1"; }
dst_q() { psql -h /tmp -p "$PORT" -U postgres -d postgres -X -A -t -q -c "$1"; }
fail=0
tables="$(src_q "select tablename from pg_tables where schemaname = 'public' order by 1")"
checked=0
for t in $tables; do
  a="$(src_q "select count(*) from public.\"$t\"")"; b="$(dst_q "select count(*) from public.\"$t\"")"
  checked=$((checked + 1))
  if [[ "$a" != "$b" ]]; then echo "   MISMATCH  $t: source $a, restored $b"; fail=1; fi
done
echo "   row counts   $checked tables compared"
for check in \
  "select coalesce(sum(grand_total),0)::text || '/' || coalesce(sum(balance),0)::text from public.invoices" \
  "select coalesce(sum(amount),0)::text from public.payments" \
  "select coalesce(sum(qty * coalesce(unit_cost,0)),0)::text from public.stock_movements" \
  "select count(*) from auth.users" \
  "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relrowsecurity" \
  "select count(*) from pg_policies where schemaname = 'public'" \
  "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'" \
  "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal"
do
  a="$(src_q "$check")"; b="$(dst_q "$check")"
  label="$(echo "$check" | sed -E 's/select (coalesce\()?(sum|count)\(([^)]*)\).*from ([a-z_.]+).*/\2(\3) \4/' | cut -c1-48)"
  if [[ "$a" == "$b" ]]; then printf '   %-50s %s\n' "$label" "$a"; else echo "   MISMATCH  $label: source $a, restored $b"; fail=1; fi
done

echo "4/4 tenant isolation still enforced after restore"
iso="$(dst_q "set role authenticated; select set_config('request.jwt.claims', '{\"sub\":\"00000000-0000-0000-0000-00000000dead\"}', false); select count(*) from public.invoices;" | tail -1)"
if [[ "$iso" == "0" ]]; then echo "   a stranger sees 0 invoices"; else echo "   FAIL stranger sees $iso invoices"; fail=1; fi

if [[ $fail == 0 ]]; then echo "RESTORE DRILL PASSED"; else echo "RESTORE DRILL FAILED"; fi
exit $fail
