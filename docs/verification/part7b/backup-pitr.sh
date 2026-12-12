#!/usr/bin/env bash
# Part 7B.1: base backup, WAL archiving and point-in-time recovery to just before a bad DELETE.
# Throwaway containers and volumes, all named p7b-pitr-*. Synthetic data only. No external hosts.
set -u
export MSYS_NO_PATHCONV=1
NET=p7b-pitr-net; P=p7b-pitr-primary; R=p7b-pitr-restore
ARCH=p7b-pitr-archive; BASE=p7b-pitr-base; RDATA=p7b-pitr-restore-data
IMG=postgres:17

cleanup() {
  docker rm -f $P $R p7b-pitr-helper >/dev/null 2>&1
  docker volume rm $ARCH $BASE $RDATA >/dev/null 2>&1
  docker network rm $NET >/dev/null 2>&1
}
cleanup
docker network create $NET >/dev/null
for v in $ARCH $BASE $RDATA; do docker volume create $v >/dev/null; done
# The archive and base volumes must be writable by the postgres user (uid 999 in the image).
docker run --rm -v $ARCH:/archive -v $BASE:/base $IMG bash -c 'chown postgres:postgres /archive /base'

echo '== versions'
docker image inspect $IMG --format 'image {{.RepoTags}} {{.Id}}'
docker version --format 'docker server {{.Server.Version}}'

docker run -d --name $P --network $NET -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=shop \
  -v $ARCH:/archive -v $BASE:/base $IMG \
  -c wal_level=replica -c archive_mode=on \
  -c "archive_command=test ! -f /archive/%f && cp %p /archive/%f" >/dev/null
for i in $(seq 1 60); do docker exec $P pg_isready -U postgres -d shop >/dev/null 2>&1 && break; sleep 1; done
sleep 3
pp() { docker exec -i $P psql -U postgres -d shop -X -q -v ON_ERROR_STOP=1 "$@"; }
pr() { docker exec -i $R psql -U postgres -d shop -X -q "$@"; }

pp -At -c "select version();"
pp -c "show wal_level;" -c "show archive_mode;" -c "show archive_command;"

echo '== schema and seed: 10 accounts of 1000.00 each (invariant: total = 10000.00), 500 orders'
pp <<'SQL'
create table account(id int primary key, balance numeric(12,2) not null check (balance >= 0));
create table orders(id bigserial primary key, account_id int not null references account(id),
                    amount numeric(12,2) not null, created_at timestamptz not null default clock_timestamp());
insert into account select g, 1000.00 from generate_series(1,10) g;
insert into orders(account_id, amount) select 1 + (g % 10), 10.00 from generate_series(1,500) g;
SQL

echo '== base backup (pg_basebackup, plain format, WAL streamed into the backup, fast checkpoint)'
start=$(date +%s)
docker exec $P pg_basebackup -U postgres -D /base/data -X stream -c fast -l p7b-base --verbose 2>&1 | tail -4
echo "base backup took $(( $(date +%s) - start )) s"
docker exec $P bash -c 'du -sh /base/data; cat /base/data/backup_label'
echo '== verify the base backup against its manifest (checksums of every file, and the WAL it needs)'
docker exec $P pg_verifybackup /base/data 2>&1

echo '== transactions after the base backup: 3 transfers, 200 more orders'
pp <<'SQL'
begin; update account set balance = balance - 250 where id = 1; update account set balance = balance + 250 where id = 2; commit;
begin; update account set balance = balance - 100 where id = 3; update account set balance = balance + 100 where id = 4; commit;
insert into orders(account_id, amount) select 1 + (g % 10), 20.00 from generate_series(1,200) g;
begin; update account set balance = balance - 40 where id = 5; update account set balance = balance + 40 where id = 6; commit;
SQL
echo '== state that must be recovered'
pp -c "select count(*) as orders, sum(amount) as order_total, max(id) as max_order_id from orders;" \
   -c "select sum(balance) as total_balance, count(*) filter (where balance <> 1000) as changed_accounts from account;"

sleep 2
TARGET=$(pp -At -c "select to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') || '+00';")
LSN_BEFORE=$(pp -At -c "select pg_current_wal_lsn();")
echo "== recorded target time: $TARGET   (WAL position at that moment: $LSN_BEFORE)"
sleep 2

echo '== the mistake: a DELETE meant for one account runs without its WHERE clause'
pp -c "delete from orders;" 2>&1
pp -At -c "select 'orders left after the DELETE: ' || count(*) from orders;"
echo '== a legitimate write after the mistake (it will NOT survive a restore to the target time)'
pp -c "insert into orders(account_id, amount) values (7, 99.00);"
pp -At -c "select 'after-mistake order id ' || max(id) from orders;"

echo '== the replica would have the same: replication copies the DELETE. Force the WAL segment to the archive.'
pp -At -c "select pg_switch_wal();" >/dev/null
sleep 3
pp -c "select archived_count, last_archived_wal, failed_count from pg_stat_archiver;"
docker exec $P bash -c 'ls -1 /archive | tail -5; echo "segments archived: $(ls -1 /archive | grep -c -v history)"; du -sh /archive'

echo '== restore into a SEPARATE container: copy the base backup, set restore_command and the target, add recovery.signal'
docker run --rm --name p7b-pitr-helper -v $BASE:/base:ro -v $RDATA:/restore $IMG bash -c "
  cp -a /base/data/. /restore/
  cat >> /restore/postgresql.auto.conf <<EOF
restore_command = 'cp /archive/%f %p'
recovery_target_time = '$TARGET'
recovery_target_action = 'promote'
archive_mode = off
EOF
  touch /restore/recovery.signal
  chown -R postgres:postgres /restore && chmod 700 /restore
  tail -4 /restore/postgresql.auto.conf; ls /restore/recovery.signal"
start=$(date +%s)
docker run -d --name $R --network $NET -e POSTGRES_PASSWORD=demo -v $RDATA:/var/lib/postgresql/data -v $ARCH:/archive:ro $IMG >/dev/null
for i in $(seq 1 120); do
  if docker exec $R psql -U postgres -d shop -X -At -c "select not pg_is_in_recovery();" 2>/dev/null | grep -q t; then break; fi
  sleep 1
done
echo "restore reached read-write after about $(( $(date +%s) - start )) s"
echo '== restore server log (recovery lines)'
docker logs $R 2>&1 | grep -E 'starting point-in-time|restored log file|redo starts|recovery stopping|redo done|selected new timeline|archive recovery complete|database system is ready' | sed -E 's/^[0-9-]+ [0-9:.]+ UTC //'

echo '== verification on the restored server'
pr -c "select pg_is_in_recovery() as in_recovery, (select timeline_id from pg_control_checkpoint()) as checkpoint_timeline;"
pr -c "select count(*) as orders, sum(amount) as order_total, max(id) as max_order_id, max(created_at) <= '$TARGET'::timestamptz as all_before_target from orders;"
pr -c "select sum(balance) as total_balance, count(*) filter (where balance <> 1000) as changed_accounts from account;"
pr -c "select id, balance from account where id between 1 and 6 order by id;"
pr -c "select count(*) as orphan_orders from orders o left join account a on a.id = o.account_id where a.id is null;"
pr -c "select count(*) as after_mistake_order from orders where amount = 99.00;"
docker exec $R bash -c 'ls /var/lib/postgresql/data/recovery.signal 2>&1; ls /var/lib/postgresql/data/pg_wal/*.history'

echo '== repair production without rolling it back: copy the deleted rows from the restored copy (logical dump of one table)'
docker exec $R pg_dump -U postgres -d shop --data-only --table=orders --format=custom -f /tmp/orders.dump
docker cp $R:/tmp/orders.dump ./p7b-orders.dump >/dev/null
docker cp ./p7b-orders.dump $P:/tmp/orders.dump >/dev/null; rm -f ./p7b-orders.dump
docker exec $P pg_restore -U postgres -d shop --data-only /tmp/orders.dump
pp -c "select count(*) as orders, sum(amount) as order_total from orders;"
pp -c "select sum(balance) as total_balance from account;"
echo '== check the sequence after a data-only restore (the dump carries a setval for orders_id_seq)'
pp -c "select last_value from orders_id_seq;"
pp -c "insert into orders(account_id, amount) values (8, 1.00);" 2>&1
pp -At -c "select setval('orders_id_seq', (select max(id) from orders));"
pp -c "insert into orders(account_id, amount) values (8, 1.00) returning id;"

cleanup
echo '== cleaned up'
