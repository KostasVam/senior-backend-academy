# Offset reset to a time older than the retained log (Part 7B, P7B.5,
# incident-event-schema-semantic-break). Runs inside a single-node apache/kafka:4.1.0
# container (Kafka 4.1 console consumer: --property, not --formatter-property);
# see RECORD.md for the docker command. All names are fictional.
#
# 1. Produce three batches of five records a few seconds apart (offsets 0-4, 5-9, 10-14).
# 2. A consumer group reads all 15 and commits.
# 3. Preview a reset of the group to a time between batch 1 and batch 2.
# 4. Try the reset while a consumer of the group is running.
# 5. Delete records below offset 10, as retention would delete old segments.
# 6. Preview a reset to a time before batch 1: older than anything retained.
# 7. A new group with auto.offset.reset=earliest: which offset does it start from?
K=/opt/kafka/bin
BS=localhost:9092
T=parcel-delivered-repro
G=sla-ledger-repro
utc() { date -u +%Y-%m-%dT%H:%M:%S.000; }

$K/kafka-topics.sh --bootstrap-server $BS --create --topic $T --partitions 1 >/dev/null
BEFORE_ALL=$(utc)
sleep 2
for b in 1 2 3; do
  for i in 1 2 3 4 5; do echo "batch$b-record$i"; done | $K/kafka-console-producer.sh --bootstrap-server $BS --topic $T 2>/dev/null
  if [ $b = 1 ]; then sleep 2; BETWEEN_1_2=$(utc); fi
  sleep 3
done
echo "## times (UTC): before batch 1 $BEFORE_ALL, between batch 1 and 2 $BETWEEN_1_2"

echo "## 2. group $G reads everything and commits"
$K/kafka-console-consumer.sh --bootstrap-server $BS --topic $T --group $G --from-beginning --max-messages 15 \
  --property print.offset=true --property print.timestamp=true 2>/dev/null | head -15
$K/kafka-consumer-groups.sh --bootstrap-server $BS --describe --group $G 2>/dev/null | awk 'NF {print $2, $3, $4, $5, $6}'

echo "## 3. preview: reset $G to $BETWEEN_1_2 (no --execute)"
$K/kafka-consumer-groups.sh --bootstrap-server $BS --group $G --topic $T --reset-offsets --to-datetime "$BETWEEN_1_2" --dry-run 2>&1 | grep -v '^$'

echo "## 4. reset while a consumer of $G is running"
$K/kafka-console-consumer.sh --bootstrap-server $BS --topic $T --group $G >/dev/null 2>&1 &
CPID=$!
sleep 8
$K/kafka-consumer-groups.sh --bootstrap-server $BS --group $G --topic $T --reset-offsets --to-datetime "$BETWEEN_1_2" --execute 2>&1 | grep -v '^$' | head -3
kill $CPID
sleep 3

echo "## 5. delete records below offset 10 (what retention does to old segments)"
echo '{"partitions":[{"topic":"'$T'","partition":0,"offset":10}],"version":1}' > /tmp/del.json
$K/kafka-delete-records.sh --bootstrap-server $BS --offset-json-file /tmp/del.json 2>&1 | grep -v '^$'
$K/kafka-get-offsets.sh --bootstrap-server $BS --topic $T --time earliest 2>/dev/null | sed 's/^/earliest retained: /'

echo "## 6. preview: reset $G to $BEFORE_ALL, older than every retained record"
$K/kafka-consumer-groups.sh --bootstrap-server $BS --group $G --topic $T --reset-offsets --to-datetime "$BEFORE_ALL" --dry-run 2>&1 | grep -v '^$'

echo "## 7. a new group with auto.offset.reset=earliest"
$K/kafka-console-consumer.sh --bootstrap-server $BS --topic $T --group sla-ledger-repro-new \
  --consumer-property auto.offset.reset=earliest --max-messages 5 \
  --property print.offset=true 2>/dev/null
