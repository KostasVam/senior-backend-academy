#!/usr/bin/env bash
# Part 7B (P7B.5): incident-stale-reads-after-failover.
# Re-runs the Part 7.0 asynchronous failover (docs/verification/part7/failover.sh) on a helpdesk
# table and records what the incident needs that 7.0 did not: WAL positions on both servers,
# commit timestamps, the timeline history file, the lost commits read from the old primary's WAL,
# a forensic copy of the old primary in an isolated container, pg_rewind --dry-run, and a commit
# waiting for a synchronous standby that is not there.
# Throwaway containers p7b-srf-*, a private network, synthetic data only. Everything is removed.
set -u
export MSYS_NO_PATHCONV=1
NET=p7b-srf-net; P=p7b-srf-primary; S=p7b-srf-standby; F=p7b-srf-forensic; VOL=p7b-srf-forensic-data
IMG=postgres:17
PGDATA=/var/lib/postgresql/data
cleanup() {
  docker rm -f $P $S $F >/dev/null 2>&1
  docker volume rm $VOL >/dev/null 2>&1
  docker network rm $NET >/dev/null 2>&1
}
cleanup
docker network create $NET >/dev/null
docker run -d --name $P --network $NET -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=helpdesk $IMG \
  -c wal_level=replica -c max_wal_senders=5 -c hot_standby=on -c wal_log_hints=on \
  -c track_commit_timestamp=on -c wal_keep_size=256MB -c wal_sender_timeout=5s >/dev/null
for i in $(seq 1 30); do docker exec $P pg_isready -U postgres -d helpdesk >/dev/null 2>&1 && break; sleep 1; done
sleep 3
sp() { docker exec -i $P psql -U postgres -d helpdesk -X -q "$@"; }
ss() { docker exec -i $S psql -U postgres -d helpdesk -X -q "$@"; }

echo '== versions'
sp -At -c "select version();"
sp -At -c "select 'wal_log_hints=' || current_setting('wal_log_hints') || ' track_commit_timestamp=' || current_setting('track_commit_timestamp') || ' data_checksums=' || current_setting('data_checksums');"

sp -c "create role repl with replication login password 'repl';"
docker exec $P bash -c "echo 'host replication repl all scram-sha-256' >> \$PGDATA/pg_hba.conf"
sp -c "select pg_reload_conf();" >/dev/null
sp -c "create table tickets(id int primary key, status text not null, note text, updated_at timestamptz not null default now());"
sp -c "insert into tickets(id, status, note) values (101, 'open', 'printer on floor 3'), (102, 'open', 'VPN drops every hour');"

docker run -d --name $S --network $NET -e POSTGRES_PASSWORD=demo --entrypoint bash $IMG -c "
  until pg_isready -h $P -U postgres; do sleep 1; done
  rm -rf $PGDATA/*
  PGPASSWORD=repl pg_basebackup -h $P -U repl -D $PGDATA -R -X stream
  chown -R postgres:postgres $PGDATA && chmod 700 $PGDATA
  exec gosu postgres postgres -c hot_standby=on -c track_commit_timestamp=on" >/dev/null
for i in $(seq 1 60); do docker exec $S pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 3

echo '== 1. replication state on the primary (asynchronous)'
sp -c "show synchronous_commit;" -c "show synchronous_standby_names;" -c "show wal_keep_size;"
sp -c "update tickets set status = 'in progress', updated_at = now() where id = 102;"
sleep 1
sp -c "select application_name, state, sync_state, sent_lsn, write_lsn, flush_lsn, replay_lsn from pg_stat_replication;"
sp -At -c "select 'primary pg_current_wal_lsn: ' || pg_current_wal_lsn();"
echo '-- standby'
ss -At -c "select 'standby receive ' || pg_last_wal_receive_lsn() || ' replay ' || pg_last_wal_replay_lsn() || ' in_recovery ' || pg_is_in_recovery();"
ss -At -c "select id, status from tickets order by id;"

echo '== 2. cut the primary off the network, then commit three changes on it'
docker network disconnect $NET $P
sp -At -c "update tickets set status = 'resolved', note = 'replaced toner', updated_at = now() where id = 101 returning 'commit acknowledged: ticket 101 resolved';"
sp -At -c "update tickets set status = 'resolved', note = 'new VPN profile pushed', updated_at = now() where id = 102 returning 'commit acknowledged: ticket 102 resolved';"
sp -At -c "insert into tickets(id, status, note) values (103, 'open', 'laptop will not boot') returning 'commit acknowledged: ticket 103 created';"
sp -At -c "select 'old primary pg_current_wal_lsn: ' || pg_current_wal_lsn();"
sp -At -c "select id, status, xmin, pg_xact_commit_timestamp(xmin) from tickets order by id;"
sleep 2
echo '-- standby before promotion'
ss -At -c "select 'standby receive ' || pg_last_wal_receive_lsn() || ' replay ' || pg_last_wal_replay_lsn() || ' last replayed commit ' || pg_last_xact_replay_timestamp();"

echo '== 3. promote the standby (the failover)'
ss -At -c "select 'promotion requested at ' || clock_timestamp();"
ss -At -c "select 'pg_promote: ' || pg_promote(wait => true);"
ss -At -c "select 'in recovery after promote: ' || pg_is_in_recovery();"
echo '-- standby server log around the promotion'
docker logs $S 2>&1 | grep -E 'promote|redo done|last completed|new timeline|recovery complete|ready to accept' | sed -E 's/^[0-9-]+ [0-9:.]+ UTC \[[0-9]+\] //'
ss -c "checkpoint;"
ss -At -c "select 'new primary timeline ' || timeline_id || ', redo ' || redo_lsn from pg_control_checkpoint();"
echo '-- timeline history file on the new primary'
ss -At -c "select pg_read_file('pg_wal/00000002.history');"
echo '-- new primary contents (what users now read)'
ss -At -c "select id, status, note from tickets order by id;"
sp -At -c "select 'old primary timeline ' || timeline_id from pg_control_checkpoint();"

echo '== 4. fence: stop the old primary (clean shutdown) before anything else touches it'
docker stop -t 60 $P >/dev/null
docker ps -a --filter name=$P --format '{{.Names}} {{.Status}}'
docker run --rm --volumes-from $P --user postgres $IMG pg_controldata $PGDATA | grep -E 'cluster state|TimeLineID|Latest checkpoint location'

echo '== 5. the old primary WAL after the switch point (commit records, timeline 1)'
SWITCH=$(ss -At -c "select split_part(split_part(pg_read_file('pg_wal/00000002.history'), E'\t', 2), E'\n', 1);")
echo "switch point from the history file: $SWITCH"
docker run --rm --volumes-from $P --user postgres $IMG \
  pg_waldump -p $PGDATA/pg_wal --timeline=1 -s "$SWITCH" -r Transaction 2>&1 | grep -v '^pg_waldump: error: error in WAL record'

echo '== 6. forensic copy of the old primary, started in an isolated container (no network, read-only)'
docker volume create $VOL >/dev/null
docker run --rm --volumes-from $P -v $VOL:/copy $IMG bash -c "cp -a $PGDATA/. /copy/"
docker run -d --name $F --network none -v $VOL:$PGDATA $IMG \
  -c track_commit_timestamp=on -c default_transaction_read_only=on >/dev/null
for i in $(seq 1 30); do docker exec $F pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 2
docker exec $F psql -U postgres -d helpdesk -X -q -At -c "select 'forensic copy: in_recovery ' || pg_is_in_recovery() || ', read_only ' || current_setting('default_transaction_read_only');"
echo '-- the forensic copy (old primary, timeline 1)'
docker exec $F psql -U postgres -d helpdesk -X -q -c "select id, status, note, pg_xact_commit_timestamp(xmin) as committed from tickets order by id;"
echo '-- the same rows as the new primary has them'
ss -c "select id, status, note, pg_xact_commit_timestamp(xmin) as committed from tickets where id in (101, 102, 103) order by id;"
docker rm -f $F >/dev/null

echo '== 7. pg_rewind --dry-run of the old primary against the new one (nothing is changed)'
docker network connect $NET $P 2>/dev/null
docker run --rm --volumes-from $P --network $NET --user postgres $IMG \
  pg_rewind --dry-run --progress --target-pgdata=$PGDATA \
  --source-server="host=$S user=postgres password=demo dbname=postgres" 2>&1

echo '== 8. synchronous commit with a named standby that is not connected'
ss -c "alter system set synchronous_standby_names = 'walreceiver';" -c "select pg_reload_conf();" >/dev/null
ss -c "show synchronous_standby_names;"
docker exec -d $S bash -c "psql -U postgres -d helpdesk -X -q -c \"set application_name = 'agent-ui'; update tickets set status = 'resolved', note = 'replaced toner (again)', updated_at = now() where id = 101;\" > /tmp/waiter.out 2>&1"
sleep 4
ss -c "select application_name, state, wait_event_type, wait_event from pg_stat_activity where application_name = 'agent-ui';"
echo '-- what another session reads while the commit waits'
ss -At -c "select 'ticket 101 as another session reads it: ' || status from tickets where id = 101;"
ss -At -c "select 'cancel sent: ' || pg_cancel_backend(pid) from pg_stat_activity where application_name = 'agent-ui';"
sleep 1
echo '-- what the waiting client received'
docker exec $S cat /tmp/waiter.out
ss -At -c "select 'ticket 101 after the wait was cancelled: ' || status from tickets where id = 101;"

cleanup
echo '== removed containers, volume and network'
