# Exp 2: c1 processes P0 without committing and is killed (kill -9); c2 owns P1 and commits.
# Shows: P0 stalls until the session timeout (12 s), lag grows on P0 only, new owner restarts at committed offset 0.
. /tmp/common.sh
mk orders-b 2 2>/dev/null
R=org.apache.kafka.clients.consumer.RangeAssignor
W topic=orders-b group=g-crash client=c1 strategy=$R mode=noCommit session=12000 > /tmp/b1.out 2>&1 &
sleep 5
W topic=orders-b group=g-crash client=c2 strategy=$R mode=normal session=12000 > /tmp/b2.out 2>&1 &
sleep 9
prod orders-b 0 0 5; prod orders-b 1 0 5
sleep 3
echo "--- before crash (c1 processed P0 0-5, no commit; c2 processed and committed P1) ---"; lag g-crash
KILL=$(now); pkill -9 -f "client=c1"; echo "KILL epoch-ms mod 1e6 = $((KILL % 1000000))"
prod orders-b 0 6 7; prod orders-b 1 6 7
sleep 1; echo "--- shortly after kill (session timeout 12 s not elapsed) ---"; lag g-crash
sleep 14; echo "--- ~20 s after kill ---"; lag g-crash
echo "=== c1 output ==="; cat /tmp/b1.out
echo "=== c2 output ==="; cat /tmp/b2.out
pkill -f Worker; sleep 1
