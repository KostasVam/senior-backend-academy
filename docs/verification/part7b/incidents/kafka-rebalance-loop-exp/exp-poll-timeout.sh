# Runs inside the apache/kafka:4.1.0 container (see run.sh next to this file).
# One topic with 2 partitions, 40 records each. A consumer processes each record in 3 s.
#  (a) max.poll.records=5, max.poll.interval.ms=10000: batch 15 s > 10 s, so the poll timer expires.
#  (b) same, two members: the slow member's eviction revokes and reassigns partitions.
#  (c) static membership (group.instance.id) with the same slow batch.
#  (d) max.poll.records=2: batch 6 s < 10 s, commits succeed.
K=/opt/kafka/bin; BS=localhost:9092
CP="/opt/kafka/libs/*:/tmp/cls"
J="java -Dlog4j2.configurationFile=/tmp/cls/log4j2.properties -cp $CP SlowWorker"
mk() { $K/kafka-topics.sh --bootstrap-server $BS --create --topic "$1" --partitions 2 >/dev/null 2>&1
       for p in 0 1; do seq 1 40 | sed "s/^/r/" | $K/kafka-console-producer.sh --bootstrap-server $BS --topic "$1" \
         --property partition=$p >/dev/null 2>&1 || true; done; }
filter() { grep -E "APP |poll timeout|LeaveGroup|leaving the group|Lost previously|Revoke previously|Adding newly|Successfully joined|Request joining|Resetting generation|Giving away|committed offset|static member|(Re-)joining" | cut -c1-400; }
lag() { $K/kafka-consumer-groups.sh --bootstrap-server $BS --describe --group $1 2>/dev/null | grep -v '^$' | awk '{print $1,$2,$3,$4,$5,$6}'; }

echo "##### (a) one member, 5 records x 3 s = 15 s per batch, max.poll.interval.ms = 10000"
mk slow-a
$J topic=slow-a group=g-a client=ca maxPollRecords=5 pollIntervalMs=10000 sleepMs=3000 seconds=40 2>&1 | filter
lag g-a

echo "##### (b) two members, both slow"
mk slow-b
$J topic=slow-b group=g-b client=cb1 maxPollRecords=5 pollIntervalMs=10000 sleepMs=3000 seconds=45 > /tmp/b1.log 2>&1 &
sleep 4
$J topic=slow-b group=g-b client=cb2 maxPollRecords=5 pollIntervalMs=10000 sleepMs=3000 seconds=41 > /tmp/b2.log 2>&1 &
wait
echo "--- cb1"; filter < /tmp/b1.log
echo "--- cb2"; filter < /tmp/b2.log
lag g-b

echo "##### (c) static member (group.instance.id=planner-0), same slow batch"
mk slow-c
$J topic=slow-c group=g-c client=cc maxPollRecords=5 pollIntervalMs=10000 sleepMs=3000 instance=planner-0 seconds=40 2>&1 | filter
lag g-c

echo "##### (d) max.poll.records = 2: 2 x 3 s = 6 s per batch, max.poll.interval.ms = 10000"
mk slow-d
$J topic=slow-d group=g-d client=cd maxPollRecords=2 pollIntervalMs=10000 sleepMs=3000 seconds=30 2>&1 | filter
lag g-d
