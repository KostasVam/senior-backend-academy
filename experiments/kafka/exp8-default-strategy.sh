# Exp 8: Java client defaults (no partition.assignment.strategy set): what is revoked when a second member joins?
. /tmp/common.sh
mk orders-d 4 2>/dev/null
W topic=orders-d group=g-default client=c1 mode=noCommit > /tmp/e1.out 2>&1 &
sleep 6
W topic=orders-d group=g-default client=c2 mode=noCommit > /tmp/e2.out 2>&1 &
sleep 12
echo "--- c1"; cat /tmp/e1.out; echo "--- c2"; cat /tmp/e2.out
pkill -f Worker; sleep 1
