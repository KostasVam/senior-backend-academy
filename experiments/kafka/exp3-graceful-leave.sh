# Exp 3: graceful leave (SIGTERM -> consumer.close() -> LeaveGroup), with and without a prior commit.
. /tmp/common.sh
R=org.apache.kafka.clients.consumer.RangeAssignor
for t in orders-leave-normal orders-leave-noCommit; do $K/kafka-topics.sh --bootstrap-server $BS --delete --topic $t 2>/dev/null; done; sleep 2  # fresh topics so offsets start at 0
for mode in normal noCommit; do
  t=orders-leave-$mode; g=g-leave-$mode
  mk $t 2 2>/dev/null
  W topic=$t group=$g client=c1 strategy=$R mode=$mode > /tmp/l1.out 2>&1 &
  sleep 5
  W topic=$t group=$g client=c2 strategy=$R mode=normal > /tmp/l2.out 2>&1 &
  sleep 9
  prod $t 0 0 3; prod $t 1 0 3; sleep 3
  echo "##### c1 mode=$mode: c1 processed P0 0-3 ($( [ $mode = normal ] && echo commits || echo 'no commit' )), then SIGTERM"
  pkill -TERM -f "client=c1"; sleep 4; prod $t 0 4 5; sleep 3   # new records after the hand-over
  echo "--- c1 ---"; grep -v "APPLY orders-leave-$mode-1" /tmp/l1.out
  echo "--- c2 (after c1 left) ---"; grep -v "COMMITTED" /tmp/l2.out | grep -v "orders-leave-$mode-1@"
  pkill -f Worker; sleep 1
done
