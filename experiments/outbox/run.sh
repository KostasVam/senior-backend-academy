#!/bin/bash
# usage: PGPORT=55432 PGUSER=sba ./run.sh   (throwaway PostgreSQL 17.2, trust auth)
# The "broker" is the append-only file broker.log, written outside any database transaction
# (publish is a side effect a rollback cannot recall).
export PATH="/c/Program Files/PostgreSQL/17/bin:$PATH"
P="psql -d postgres -X -q -At"
: > broker.log
$P -f schema.sql 2>/dev/null
echo "== 1. business row + outbox row commit together"
$P -c "BEGIN; INSERT INTO orders VALUES ('o1',10); INSERT INTO outbox(event,order_id) VALUES ('o1-created','o1'); COMMIT;"
$P -c "select 'orders='||count(*)||' outbox='||count(*) from orders, outbox"
echo "== 1b. second statement fails (CHECK) -> both roll back"
$P -c "BEGIN; INSERT INTO outbox(event,order_id) VALUES ('o2-created','o2'); INSERT INTO orders VALUES ('o2',0); COMMIT;" 2>&1 | grep ERROR
$P -c "select 'orders='||(select count(*) from orders)||' outbox='||(select count(*) from outbox)"
echo "== 1c. backend killed after both INSERTs, before COMMIT"
( $P -c "BEGIN; INSERT INTO orders VALUES ('o3',5); INSERT INTO outbox(event,order_id) VALUES ('o3-created','o3'); SELECT pg_sleep(30);" 2>&1 | grep -c FATAL | sed 's/^/FATAL lines seen by client: /' ) &
sleep 2
$P -c "select pg_terminate_backend(pid) from pg_stat_activity where query like '%o3-created%pg_sleep%' and pid<>pg_backend_pid()" >/dev/null
wait
$P -c "select 'orders='||(select count(*) from orders)||' outbox='||(select count(*) from outbox)||' (o3 absent from both)'"

echo "== 2. relay publishes (file append), crashes before marking, restarts -> second copy"
# crash = psql exits (\quit) after the publish and before the UPDATE; the tx rolls back
$P <<'SQL'
BEGIN;
SELECT event AS ev FROM outbox WHERE NOT published ORDER BY seq LIMIT 1 FOR UPDATE SKIP LOCKED \gset
\o | cat >> broker.log
SELECT 'relay-1 '||:'ev';
\o
\echo relay-1 published :ev, now crashes before UPDATE
\quit
SQL
$P <<'SQL'
BEGIN;
SELECT event AS ev FROM outbox WHERE NOT published ORDER BY seq LIMIT 1 FOR UPDATE SKIP LOCKED \gset
\o | cat >> broker.log
SELECT 'relay-2 '||:'ev';
\o
UPDATE outbox SET published=true WHERE event=:'ev';
COMMIT;
SQL
cat broker.log
echo "== 2b. consumer: processed_events id + effect in ONE transaction, ON CONFLICT DO NOTHING"
for n in 1 2; do
$P <<'SQL'
BEGIN;
INSERT INTO processed_events VALUES ('o1-created') ON CONFLICT DO NOTHING;
INSERT INTO consumer_effects SELECT 'o1','o1-created' WHERE (SELECT count(*) FROM processed_events)=1 AND NOT EXISTS (SELECT 1 FROM consumer_effects);
COMMIT;
SQL
done
$P -c "select 'copies delivered='||2||', effects='||count(*) from consumer_effects"

echo "== 3. two relays, FOR UPDATE SKIP LOCKED, 4 rows, each takes 2 and holds locks 2s"
$P -c "TRUNCATE outbox RESTART IDENTITY; INSERT INTO outbox(event,order_id) SELECT 'e'||g,'o'||g FROM generate_series(1,4) g;"
: > broker.log
relay() { # $1 name, $2 batch, $3 hold seconds after publish, $4 pause before publish
$P <<SQL
BEGIN;
SELECT string_agg(event, ' ') AS evs FROM (SELECT event FROM outbox WHERE NOT published ORDER BY seq LIMIT $2 FOR UPDATE SKIP LOCKED) s \gset
SELECT pg_sleep(${4:-0});
\o | cat >> broker.log
SELECT '$1 '||e FROM unnest(string_to_array(:'evs',' ')) e;
\o
SELECT pg_sleep($3);
UPDATE outbox SET published=true WHERE event = ANY(string_to_array(:'evs',' '));
COMMIT;
SQL
}
relay A 2 2 & sleep 0.7; relay B 2 0 & wait
sort broker.log | tr '\n' ';'; echo
echo "distinct events: $(awk '{print $2}' broker.log | sort -u | wc -l) of $(wc -l < broker.log) published"

echo "== 4. ordering for ONE aggregate (4 events of order o7), two relays, batch 1"
$P -c "TRUNCATE outbox RESTART IDENTITY; INSERT INTO outbox(event,order_id) SELECT 'o7-v'||g,'o7' FROM generate_series(1,4) g;"
: > broker.log
# A takes v1 and pauses 3s before publishing it; B loops and takes v2.. while A holds v1's lock
( relay A 1 0 3 ) & sleep 0.7; ( relay B 1 0; relay B 1 0; relay B 1 0 ) & wait
cat broker.log | tr '\n' ';'; echo
echo "== 5. single relay, ORDER BY seq: global order by outbox sequence"
$P -c "UPDATE outbox SET published=false"
: > broker.log
relay C 1 0; relay C 1 0; relay C 1 0; relay C 1 0
cat broker.log | tr '\n' ';'; echo
