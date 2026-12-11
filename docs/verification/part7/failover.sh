#!/usr/bin/env bash
# Asynchronous streaming replication, a promotion while the standby is behind, and split brain.
# Two throwaway containers on a private Docker network. Synthetic data only.
set -u
NET=academy-ha; P=academy-primary; S=academy-standby
docker rm -f $P $S >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1
docker network create $NET >/dev/null
docker run -d --name $P --network $NET -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=demo postgres:17 \
  -c wal_level=replica -c max_wal_senders=5 -c hot_standby=on >/dev/null
for i in $(seq 1 30); do docker exec $P pg_isready -U postgres -d demo >/dev/null 2>&1 && break; sleep 1; done
sleep 3
docker exec $P psql -U postgres -d demo -X -q -c "create role repl with replication login password 'repl';"
docker exec $P bash -c "echo 'host replication repl all scram-sha-256' >> \$PGDATA/pg_hba.conf"
docker exec $P psql -U postgres -X -q -c "select pg_reload_conf();" >/dev/null
docker exec $P psql -U postgres -d demo -X -q -c "create table payments(id int primary key, note text); insert into payments values (1,'before standby');"

# Standby: base backup with -R writes primary_conninfo and standby.signal.
docker run -d --name $S --network $NET -e POSTGRES_PASSWORD=demo --entrypoint bash postgres:17 -c "
  until pg_isready -h $P -U postgres; do sleep 1; done
  rm -rf /var/lib/postgresql/data/*
  PGPASSWORD=repl pg_basebackup -h $P -U repl -D /var/lib/postgresql/data -R -X stream
  chown -R postgres:postgres /var/lib/postgresql/data && chmod 700 /var/lib/postgresql/data
  exec gosu postgres postgres -c hot_standby=on" >/dev/null
for i in $(seq 1 60); do docker exec $S pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 3
sp() { docker exec -i $P psql -U postgres -d demo -X -q "$@"; }
ss() { docker exec -i $S psql -U postgres -d demo -X -q "$@"; }

echo '== replication state on the primary'
sp -c "select application_name, state, sync_state from pg_stat_replication;"
sp -c "show synchronous_commit;" -c "show synchronous_standby_names;"
sp -c "insert into payments values (2,'replicated');"
sleep 1
echo '== standby sees'; ss -At -c "select id, note, pg_is_in_recovery() from payments order by id;"

echo '== cut the network between them, then commit on the primary'
docker network disconnect $NET $P
sp -c "insert into payments values (3,'committed on primary while standby was cut off');"
sp -At -c "select 'primary reports commit of id 3: ' || count(*) from payments where id = 3;"
sleep 2
echo '== promote the standby (the failover)'
ss -At -c "select pg_promote(wait => true);"
ss -At -c "select 'standby in recovery after promote: ' || pg_is_in_recovery();"
echo '== new primary contents'; ss -At -c "select id, note from payments order by id;"
echo '== old primary still accepts writes (split brain without fencing)'
sp -c "insert into payments values (4,'written to the OLD primary after failover');"
ss -c "insert into payments values (4,'written to the NEW primary after failover');"
echo '== old primary'; sp -At -c "select id, note from payments order by id;"
echo '== new primary'; ss -At -c "select id, note from payments order by id;"
echo '== timelines'; sp -At -c "select 'old primary timeline ' || timeline_id from pg_control_checkpoint();"
ss -c "checkpoint;"; ss -At -c "select 'new primary timeline ' || timeline_id from pg_control_checkpoint();"
docker rm -f $P $S >/dev/null; docker network rm $NET >/dev/null
