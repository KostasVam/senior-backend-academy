#!/usr/bin/env bash
# Which locks does adding a foreign key take, and what waits behind it? Synthetic data only.
set -u
C=academy-fklocks
docker rm -f $C >/dev/null 2>&1
docker run -d --name $C -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=demo postgres:17 >/dev/null
for i in $(seq 1 30); do docker exec $C pg_isready -U postgres -d demo >/dev/null 2>&1 && break; sleep 1; done
sleep 2
q() { docker exec -i $C psql -U postgres -d demo -X -q "$@"; }
q -c "create table orders(id bigint primary key); insert into orders select generate_series(1,1000);
      create table order_line(id bigint primary key, order_id bigint not null); insert into order_line select g, 1 + g % 1000 from generate_series(1,5000) g;"

echo '== A: an open transaction that wrote one order (ROW EXCLUSIVE on orders)'
( q -c "begin; update orders set id = id where id = 1; select pg_sleep(15); commit;" >/dev/null 2>&1 ) &
sleep 2
echo '== B: add the foreign key (plain, validating)'
( q -c "set application_name='add-fk'; alter table order_line add constraint order_line_order_fk foreign key (order_id) references orders(id);" 2>&1 | sed 's/^/[B] /' ) &
sleep 2
( q -c "set application_name='reader-orders'; select count(*) from orders;" 2>&1 | sed 's/^/[R1] /'; echo "[R1] done" ) &
( q -c "set application_name='reader-lines'; select count(*) from order_line;" 2>&1 | sed 's/^/[R2] /'; echo "[R2] done" ) &
( q -c "set application_name='writer-lines'; insert into order_line values (999999, 5);" 2>&1 | sed 's/^/[W] /'; echo "[W] done" ) &
sleep 3
echo '== locks while waiting'
q -c "select a.application_name, l.relation::regclass as rel, l.mode, l.granted from pg_locks l join pg_stat_activity a using(pid) where l.relation in ('orders'::regclass,'order_line'::regclass) order by 1,2;"
q -c "select application_name, wait_event_type, pg_blocking_pids(pid) as blocked_by from pg_stat_activity where datname='demo' and pid<>pg_backend_pid() and application_name<>'' order by 1;"
wait

echo
echo '== NOT VALID then VALIDATE: locks held by VALIDATE'
q -c "alter table order_line drop constraint order_line_order_fk;"
q -c "alter table order_line add constraint order_line_order_fk foreign key (order_id) references orders(id) not valid;"
( q -c "set application_name='validate'; begin; alter table order_line validate constraint order_line_order_fk; select pg_sleep(4); commit;" >/dev/null 2>&1 ) &
sleep 2
q -c "select a.application_name, l.relation::regclass as rel, l.mode, l.granted from pg_locks l join pg_stat_activity a using(pid) where l.relation in ('orders'::regclass,'order_line'::regclass) and a.application_name='validate' order by 2;"
( q -c "insert into order_line values (1000000, 7);" 2>&1 | sed 's/^/[W2] /'; echo "[W2] insert during validate finished" )
wait
docker rm -f $C >/dev/null
