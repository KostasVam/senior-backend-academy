# Exp 1: range assignment, members beyond partition count, classic protocol + RangeAssignor
. /tmp/common.sh
mk orders-a 4 2>/dev/null
R=org.apache.kafka.clients.consumer.RangeAssignor
for c in c1 c2 c3 c4 c5; do
  W topic=orders-a group=g-scale client=$c strategy=$R mode=noCommit > /tmp/$c.out 2>&1 &
  sleep 9
  echo "=== after $c joined ==="
  members g-scale | awk '{print $2, $NF, $0}' | sed -E 's/-[0-9a-f-]{36}//' | cut -c1-200
done
pkill -f Worker.java; sleep 1
