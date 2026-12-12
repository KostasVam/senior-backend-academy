#!/usr/bin/env bash
# Part 7B (P7B.5): extends docs/verification/part7/lockqueue.sh for incident-migration-lock-queue.
# Throwaway containers named p7b-mlq-*; synthetic data only. Image postgres:17 (17.2 locally).
#
#   A. A long REPEATABLE READ transaction that read `orders` and is now running a statement on
#      another table; a Flyway-like migration (ADD COLUMN ... NOT NULL DEFAULT, metadata-only since
#      PostgreSQL 11) queues for ACCESS EXCLUSIVE; a reader, an insert and a plain EXPLAIN queue
#      behind it. Then pg_cancel_backend on the migration.
#   B. Same setup, then pg_terminate_backend on the long transaction instead. Checks that the
#      ALTER did not rewrite the table (relfilenode unchanged, atthasmissing true).
#   C. The migration's client is removed while the ALTER waits (as when a pod is deleted): does the
#      server backend keep its place in the queue? Then with client_connection_check_interval.
#   D. transaction_timeout (new in PostgreSQL 17) ends a long reporting transaction.
#
# Usage: bash lockqueue_7b.sh > lockqueue_7b.out.txt 2>&1
set -u
C=p7b-mlq-pg
IMAGE=postgres:17
NET=p7b-mlq-net
cleanup() {
  docker rm -f $C p7b-mlq-client p7b-mlq-client2 >/dev/null 2>&1
  docker network rm $NET >/dev/null 2>&1
}
cleanup
trap cleanup EXIT
docker network create $NET >/dev/null
docker run -d --name $C --network $NET -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=demo $IMAGE >/dev/null
docker image inspect $IMAGE --format 'image digest: {{index .RepoDigests 0}}'
for _ in $(seq 1 60); do docker exec $C pg_isready -U postgres -d demo >/dev/null 2>&1 && break; sleep 1; done
sleep 2
q() { docker exec -i $C psql -U postgres -d demo -X -q -v ON_ERROR_STOP=0 "$@"; }
ts() { date -u +%H:%M:%S; }

echo '== version'
q -At -c 'select version()'
q -c "select name, setting from pg_settings where name in ('lock_timeout','statement_timeout','idle_in_transaction_session_timeout','transaction_timeout','client_connection_check_interval') order by name;"

setup() {
  q -c "drop table if exists orders, payment_captures;
        create table orders(id bigint primary key, status text not null, total numeric(10,2) not null);
        insert into orders select g, 'placed', 64.80 from generate_series(1,1000) g;
        create table payment_captures(id bigint primary key, order_id bigint not null, amount numeric(10,2));
        insert into payment_captures select g, g, 64.80 from generate_series(1,1000) g;"
}

# The long transaction: statements sent one by one on stdin, so pg_stat_activity shows the current one.
start_export() { # $1 = seconds the statement on payment_captures lasts
  ( {
      echo "set application_name='settlement-export';"
      echo "begin isolation level repeatable read;"
      echo "select count(*) from orders;"
      echo "select count(*), pg_sleep($1) from payment_captures;"
      echo "commit;"
    } | q 2>&1 | sed 's/^/[export] /' ) &
}
snapshot() {
  echo "-- pg_stat_activity at $(ts)"
  q -c "select pid, application_name, state, wait_event_type, wait_event, left(query,62) as query, pg_blocking_pids(pid) as blocked_by
        from pg_stat_activity where datname='demo' and pid<>pg_backend_pid() and backend_type='client backend' order by backend_start;"
  echo "-- pg_locks on orders at $(ts)"
  q -c "select l.pid, a.application_name, l.mode, l.granted from pg_locks l join pg_stat_activity a using(pid)
        where l.relation='orders'::regclass order by l.granted desc, l.pid;"
}
pid_of() { q -At -c "select pid from pg_stat_activity where application_name='$1' and datname='demo' limit 1"; }

echo
echo '######## A. queue behind a waiting migration, then pg_cancel_backend on the migration'
setup
q -At -c "select 'relfilenode before: ' || pg_relation_filenode('orders')"
start_export 40
sleep 2
( q -c "set application_name='flyway'; alter table orders add column substitution_pref text not null default 'allow';" 2>&1 | sed 's/^/[flyway] /' ) &
sleep 2
( s=$(date +%s); q -c "set application_name='checkout-read'; select count(*) from orders where id < 10;" 2>&1 | sed 's/^/[read] /'; echo "[read] finished $(ts), waited $(( $(date +%s) - s ))s" ) &
( s=$(date +%s); q -c "set application_name='checkout-insert'; insert into orders values (5001,'placed',64.80);" 2>&1 | sed 's/^/[insert] /'; echo "[insert] finished $(ts), waited $(( $(date +%s) - s ))s" ) &
( q -c "set application_name='explain'; set lock_timeout='3s'; explain select * from orders where id = 1;" 2>&1 | sed 's/^/[explain] /' ) &
sleep 2
snapshot
sleep 2
MIG=$(pid_of flyway)
echo "-- $(ts) select pg_cancel_backend($MIG)  (the migration)"
q -At -c "select pg_cancel_backend($MIG)"
sleep 2
echo "-- after the cancel, at $(ts)"
q -c "select application_name, state, wait_event_type, wait_event from pg_stat_activity where datname='demo' and pid<>pg_backend_pid() and backend_type='client backend' order by backend_start;"
q -c "select count(*) as substitution_pref_columns from information_schema.columns where table_name='orders' and column_name='substitution_pref';"
echo "-- terminating the export of part A so part B starts clean"
q -At -c "select pg_terminate_backend(pid) from pg_stat_activity where application_name='settlement-export'" >/dev/null
wait

echo
echo '######## B. same queue, then pg_terminate_backend on the long transaction'
setup
q -At -c "select 'relfilenode before: ' || pg_relation_filenode('orders')"
start_export 40
sleep 2
( s=$(date +%s); q -c "set application_name='flyway'" -c "\\timing on" -c "alter table orders add column substitution_pref text not null default 'allow';" 2>&1 | sed 's/^/[flyway] /'; echo "[flyway] finished $(ts), waited $(( $(date +%s) - s ))s" ) &
sleep 2
( s=$(date +%s); q -c "set application_name='checkout-read'; select count(*) from orders where id < 10;" 2>&1 | sed 's/^/[read] /'; echo "[read] finished $(ts), waited $(( $(date +%s) - s ))s" ) &
sleep 2
snapshot
EXP=$(pid_of settlement-export)
echo "-- $(ts) select pg_terminate_backend($EXP)  (the long transaction)"
q -At -c "select pg_terminate_backend($EXP)"
sleep 2
wait
q -At -c "select 'relfilenode after: ' || pg_relation_filenode('orders')"
q -c "select attname, atthasmissing, attmissingval from pg_attribute where attrelid='orders'::regclass and attname='substitution_pref';"
echo '-- the same ALTER on an idle copy of the table, timed'
q -c "create table orders_copy as select id, status, total from orders;" -c "\\timing on" -c "alter table orders_copy add column substitution_pref text not null default 'allow';"

echo
echo '######## C. the migration client disappears while its ALTER waits (pod deleted)'
setup
start_export 25
sleep 2
# A separate client container stands in for the application pod; Flyway runs DDL in a transaction.
docker run -d --name p7b-mlq-client --network $NET -e PGPASSWORD=demo $IMAGE \
  sh -c "{ echo \"set application_name='flyway';\"; echo 'begin;'; echo \"alter table orders add column substitution_pref text not null default 'allow';\"; sleep 120; echo 'commit;'; } | psql -h $C -U postgres -d demo -X" >/dev/null
sleep 3
echo "-- before removing the client, at $(ts)"
q -c "select application_name, state, wait_event_type, wait_event, pg_blocking_pids(pid) as blocked_by from pg_stat_activity where application_name in ('flyway','settlement-export');"
echo "-- $(ts) docker rm -f p7b-mlq-client"
docker rm -f p7b-mlq-client >/dev/null
sleep 3
echo "-- 3 s after removing the client, at $(ts)"
q -c "select application_name, state, wait_event_type, wait_event, pg_blocking_pids(pid) as blocked_by from pg_stat_activity where application_name in ('flyway','settlement-export');"
( s=$(date +%s); q -c "set application_name='checkout-read'; select count(*) from orders where id < 10;" 2>&1 | sed 's/^/[read] /'; echo "[read] finished $(ts), waited $(( $(date +%s) - s ))s" ) &
wait
echo "-- after the export committed, at $(ts)"
q -c "select count(*) as flyway_backends from pg_stat_activity where application_name='flyway';"
q -c "select count(*) as substitution_pref_columns from information_schema.columns where table_name='orders' and column_name='substitution_pref';"

echo
echo '-- C2. the same with client_connection_check_interval = 1s on the migration session'
start_export 20
sleep 2
docker run -d --name p7b-mlq-client2 --network $NET -e PGPASSWORD=demo $IMAGE \
  sh -c "{ echo \"set application_name='flyway';\"; echo \"set client_connection_check_interval='1s';\"; echo 'begin;'; echo \"alter table orders add column substitution_pref text not null default 'allow';\"; sleep 120; } | psql -h $C -U postgres -d demo -X" >/dev/null
sleep 3
echo "-- $(ts) docker rm -f p7b-mlq-client2"
docker rm -f p7b-mlq-client2 >/dev/null
sleep 4
echo "-- 4 s after removing the client, at $(ts)"
q -c "select application_name, state, wait_event_type, wait_event from pg_stat_activity where application_name in ('flyway','settlement-export');"
q -At -c "select pg_terminate_backend(pid) from pg_stat_activity where application_name='settlement-export'" >/dev/null
wait

echo
echo '######## D. transaction_timeout ends a long reporting transaction (PostgreSQL 17)'
q -c "set transaction_timeout='3s';" -c "begin;" -c "select count(*) from orders;" -c "select pg_sleep(6);" 2>&1 | sed 's/^/[report] /'
echo '== done'
