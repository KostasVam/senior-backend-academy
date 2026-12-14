#!/bin/sh
# Part 7A (design-idempotency-service): 8 concurrent copies of the same request, for each of 10 keys.
# Run inside a throwaway PostgreSQL container:
#   docker run -d --rm --name sba7a-pg -e POSTGRES_PASSWORD=local-only postgres:17
#   docker cp idempotency-claim.sh sba7a-pg:/tmp/ && docker exec -u postgres sba7a-pg sh /tmp/idempotency-claim.sh
#   docker stop sba7a-pg
# Case 1, check-then-act: read the key; if absent, execute (insert the payment), then record the key.
#   This is the pattern of a record kept apart from the business transaction, or looked up first.
# Case 2, claim in the transaction: INSERT ... ON CONFLICT DO NOTHING on the key, and execute only
#   if this transaction inserted it, all in one transaction (a DO block runs as one transaction).
# Case 3, first claimant rolls back: as case 2, but copy 1 of each key, if it wins the claim, raises an
#   error after 200 ms, so its claim rolls back; the copies waiting on the unique index must then execute.
#   The other copies start 100 ms after copy 1, so that copy 1 normally wins.
# Every copy's exit status is collected: only the deliberate rollbacks of case 3 may fail.
set -eu
KEYS=10
COPIES=8
Q="psql -X -q -t -A -v ON_ERROR_STOP=1 -d postgres"

$Q -c "DROP TABLE IF EXISTS idem, payments;
       CREATE TABLE idem (k text PRIMARY KEY);
       CREATE TABLE payments (id bigserial PRIMARY KEY, k text NOT NULL);" > /dev/null

run_case() {
  name=$1
  $Q -c "TRUNCATE idem, payments;" > /dev/null
  rm -f /tmp/rc.*
  key=1
  while [ $key -le $KEYS ]; do
    c=1
    while [ $c -le $COPIES ]; do
      (
        set +e
        # case 3: the other copies start 100 ms later, so copy 1 normally wins the claim
        if [ "$name" = "first-claimant-rolls-back" ] && [ $c -ne 1 ]; then sleep 0.1; fi
        if [ "$name" = "check-then-act" ]; then
          n=$($Q -c "SELECT count(*) FROM idem WHERE k = 'key-$key'")
          if [ "$n" = "0" ]; then
            $Q -c "INSERT INTO payments (k) VALUES ('key-$key')" > /dev/null
            $Q -c "INSERT INTO idem (k) VALUES ('key-$key') ON CONFLICT DO NOTHING" > /dev/null
          fi
        elif [ "$name" = "first-claimant-rolls-back" ] && [ $c -eq 1 ]; then
          $Q -c "DO \$\$ BEGIN
                   INSERT INTO idem (k) VALUES ('key-$key') ON CONFLICT DO NOTHING;
                   IF FOUND THEN
                     PERFORM pg_sleep(0.2);
                     RAISE EXCEPTION 'deliberate rollback';
                   END IF;
                 END \$\$;" > /dev/null 2>&1
        else
          $Q -c "DO \$\$ BEGIN
                   INSERT INTO idem (k) VALUES ('key-$key') ON CONFLICT DO NOTHING;
                   IF FOUND THEN
                     PERFORM pg_sleep(0.05);
                     INSERT INTO payments (k) VALUES ('key-$key');
                   END IF;
                 END \$\$;" > /dev/null
        fi
        echo $? > /tmp/rc.$key.$c
      ) &
      c=$((c + 1))
    done
    key=$((key + 1))
  done
  wait
  failed=$(cat /tmp/rc.* | grep -vc '^0$' || true)
  echo "$name: failed copies $failed; $($Q -c "SELECT count(*) FROM payments") payments for $KEYS keys ($((KEYS * COPIES)) requests); keys executed more than once: $($Q -c "SELECT count(*) FROM (SELECT k FROM payments GROUP BY k HAVING count(*) > 1) d")"
}

echo "$($Q -c 'SHOW server_version'), default isolation $($Q -c 'SHOW default_transaction_isolation')"
for run in 1 2 3; do
  run_case check-then-act
  run_case claim-in-transaction
  run_case first-claimant-rolls-back
done
