#!/usr/bin/env bash
# Reproduce a migration blocked behind an open transaction, and the queue it creates.
# Synthetic data only; a throwaway container named academy-lockqueue.
set -u
C=academy-lockqueue
docker rm -f $C >/dev/null 2>&1
docker run -d --name $C -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=demo postgres:17 >/dev/null
for i in $(seq 1 30); do docker exec $C pg_isready -U postgres -d demo >/dev/null 2>&1 && break; sleep 1; done
sleep 2
q() { docker exec -i $C psql -U postgres -d demo -X -q -v ON_ERROR_STOP=0 "$@"; }

echo '== version'; q -At -c 'select version()'
q -c "create table orders(id bigint primary key, status text not null); insert into orders select g, 'open' from generate_series(1,1000) g;"

echo '== session A: a transaction that read the table and stays open (idle in transaction)'
( q -c "begin; select count(*) from orders; select pg_sleep(25); commit;" >/dev/null 2>&1 ) &
sleep 2
echo '== session B: the migration (needs ACCESS EXCLUSIVE)'
( q -c "set application_name='migration'; alter table orders add column note text;" 2>&1 | sed 's/^/[B] /' ) &
sleep 2
echo '== session C and D: ordinary reads that arrive after the migration'
( q -c "set application_name='reader-1'; select count(*) from orders;" 2>&1 | sed 's/^/[C] /' ) &
( q -c "set application_name='reader-2'; select count(*) from orders where id < 10;" 2>&1 | sed 's/^/[D] /' ) &
sleep 3
echo '== pg_stat_activity while waiting'
q -c "select pid, application_name, state, wait_event_type, wait_event, left(query,60) as query, pg_blocking_pids(pid) as blocked_by from pg_stat_activity where datname='demo' and pid<>pg_backend_pid() order by backend_start;"
echo '== pg_locks on orders'
q -c "select l.pid, a.application_name, l.mode, l.granted from pg_locks l join pg_stat_activity a using(pid) where l.relation='orders'::regclass order by l.granted desc, l.pid;"
wait
echo '== after session A committed: all statements completed (see [B] [C] [D] output above)'

echo
echo '== with lock_timeout: the migration gives up instead of holding the queue'
( q -c "begin; select count(*) from orders; select pg_sleep(12); commit;" >/dev/null 2>&1 ) &
sleep 2
start=$(date +%s)
( q -c "set lock_timeout='2s'; set application_name='migration'; alter table orders add column note2 text;" 2>&1 | sed 's/^/[B2] /' ) &
sleep 1
( q -c "set application_name='reader-3'; select count(*) from orders;" 2>&1 | sed 's/^/[C2] /'; echo "[C2] reader finished after $(( $(date +%s) - start ))s from migration start" ) &
wait
docker rm -f $C >/dev/null
