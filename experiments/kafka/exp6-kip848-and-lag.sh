# Exp 6: (a) consumer protocol (KIP-848, group.protocol=consumer): what is revoked when a member joins;
#        (b) lag = log end offset - committed offset.
. /tmp/common.sh
echo "##### (a) group.protocol=consumer, server assignor range: c1 alone, then c2 joins"
mk orders-n 4 2>/dev/null
W topic=orders-n group=g-848 client=c1 protocol=consumer remote=range mode=noCommit > /tmp/n1.out 2>&1 &
sleep 6
W topic=orders-n group=g-848 client=c2 protocol=consumer remote=range mode=noCommit > /tmp/n2.out 2>&1 &
sleep 10
echo "--- c1"; cat /tmp/n1.out; echo "--- c2"; cat /tmp/n2.out
members g-848 | cut -c1-160
pkill -f Worker; sleep 1
echo; echo "##### (b) lag: consumer commits through offset 6 (position 6), then 3 more records arrive"
mk orders-lag 1 2>/dev/null
prod orders-lag 0 1 6
W topic=orders-lag group=g-lag client=c1 mode=normal > /tmp/lag.out 2>&1 &
sleep 8; pkill -9 -f Worker; sleep 1
prod orders-lag 0 7 9
lag g-lag
