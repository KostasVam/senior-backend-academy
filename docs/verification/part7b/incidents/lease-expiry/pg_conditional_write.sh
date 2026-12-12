#!/usr/bin/env bash
# PostgreSQL 17 conditional-write demonstration for incident-lease-expiry-stale-writer.
# Starts a throwaway container (p7b-lease-pg), runs pg_conditional_write.sql, then a concurrent
# case: the stale writer (epoch 417) blocks on the fence row held by epoch 418's open transaction
# and, once 418 commits, re-checks the row and applies nothing. Removes the container at the end.
# Usage: bash pg_conditional_write.sh > pg_conditional_write.out.txt 2>&1
set -euo pipefail
cd "$(dirname "$0")"
NAME=p7b-lease-pg
IMAGE=postgres:17.6
docker rm -f "$NAME" >/dev/null 2>&1 || true
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
echo "\$ docker run -d --name $NAME -e POSTGRES_PASSWORD=x $IMAGE"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=x "$IMAGE" >/dev/null
docker image inspect "$IMAGE" --format '{{index .RepoDigests 0}}'
for _ in $(seq 1 60); do
  if docker exec "$NAME" pg_isready -U postgres -q 2>/dev/null; then break; fi
  sleep 1
done
sleep 2
PSQL=(docker exec -i "$NAME" psql -X -U postgres -v ON_ERROR_STOP=1)

echo
echo "### Part 1-3: pg_conditional_write.sql (psql -e echoes each statement)"
"${PSQL[@]}" -e < pg_conditional_write.sql

echo
echo "### Part 4: concurrent writers on the fence row (READ COMMITTED, the default)"
"${PSQL[@]}" -q -c "UPDATE reconciler_fence SET max_epoch = 417; UPDATE stock_levels SET available = 20;"
FENCED='WITH fence AS (UPDATE reconciler_fence SET max_epoch = :E WHERE scope = '"'dc-2'"' AND max_epoch <= :E RETURNING max_epoch),
 a(sku, delta) AS (VALUES ('"'SKU-40417'"', 1), ('"'SKU-40418'"', 6), ('"'SKU-40419'"', -3)),
 upd AS (UPDATE stock_levels s SET available = s.available + a.delta FROM a, fence WHERE s.warehouse = '"'dc-2'"' AND s.sku = a.sku RETURNING s.sku)
SELECT :E AS epoch, count(*) AS rows_applied, to_char(clock_timestamp(), '"'HH24:MI:SS.MS'"') AS finished_at FROM upd;'
# Session 1 (epoch 418) opens a transaction, applies, and holds it open for 3 s before COMMIT.
printf '%s\n' "BEGIN;" "\\set E 418" "$FENCED" "SELECT pg_sleep(3);" "COMMIT;" \
  | docker exec -i "$NAME" psql -X -U postgres -q -v ON_ERROR_STOP=1 > s1.tmp &
S1=$!
sleep 1
# Session 2 (epoch 417) starts 1 s later; it waits for session 1's row lock, then re-checks.
printf '%s\n' "\\set E 417" "SELECT to_char(clock_timestamp(), 'HH24:MI:SS.MS') AS started_at;" "$FENCED" \
  | docker exec -i "$NAME" psql -X -U postgres -q -v ON_ERROR_STOP=1 > s2.tmp
wait "$S1"
echo "-- session 1 (epoch 418, commits after 3 s):"
cat s1.tmp
echo "-- session 2 (epoch 417, started 1 s after session 1):"
cat s2.tmp
rm -f s1.tmp s2.tmp
"${PSQL[@]}" -c "SELECT sku, available FROM stock_levels ORDER BY sku;" -c "SELECT * FROM reconciler_fence;"
echo "### container $NAME removed on exit"
