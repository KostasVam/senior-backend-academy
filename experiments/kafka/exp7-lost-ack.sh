# Exp 7 (broker with advertised listener localhost:19092, see README): lost produce acknowledgement.
# DropProxy swallows the first Produce response; the producer times out and retries. Compare idempotence off / on.
. /tmp/common.sh
BS=localhost:19092
java -cp "$CP" DropProxy > /tmp/proxy.out 2>&1 &
sleep 1
for idem in false true; do
  t=lostack-$idem-$$
  $K/kafka-topics.sh --bootstrap-server localhost:9092 --create --topic $t --partitions 1 >/dev/null
  rm -f /tmp/dropped; : > /tmp/proxy.out
  echo "##### enable.idempotence=$idem"
  java -cp "$CP" Prod2 $t $idem 2>/dev/null
  cat /tmp/proxy.out; echo
  echo "log end offset (= number of records in the log) of $t:"
  $K/kafka-get-offsets.sh --bootstrap-server $BS --topic $t --time -1 2>/dev/null
done
pkill -f DropProxy
