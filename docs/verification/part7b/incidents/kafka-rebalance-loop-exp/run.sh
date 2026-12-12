#!/bin/sh
# usage (Git Bash, from repo root):
#   docker run -d --name sba-p7b3-kafka apache/kafka:4.1.0
#   sh docs/verification/part7b/incidents/kafka-rebalance-loop-exp/run.sh > docs/verification/part7b/incidents/kafka-rebalance-loop-exp/exp-poll-timeout.out.txt
# Compiles SlowWorker against the kafka-clients jar taken from the image (JDK 17 on the host, --release 11).
D=docs/verification/part7b/incidents/kafka-rebalance-loop-exp
T=$D/.build; mkdir -p "$T"
MSYS_NO_PATHCONV=1 docker cp sba-p7b3-kafka:/opt/kafka/libs/kafka-clients-4.1.0.jar "$T/" >/dev/null
mkdir -p "$T/cls"
javac --release 11 -cp "$T/kafka-clients-4.1.0.jar" -d "$T/cls" "$D/SlowWorker.java"
cp "$D/log4j2.properties" "$T/cls/"
MSYS_NO_PATHCONV=1 docker exec sba-p7b3-kafka mkdir -p /tmp/cls
MSYS_NO_PATHCONV=1 docker cp "$T/cls/." sba-p7b3-kafka:/tmp/cls/
MSYS_NO_PATHCONV=1 docker cp "$D/exp-poll-timeout.sh" sba-p7b3-kafka:/tmp/
echo "# Kafka image apache/kafka:4.1.0 (broker and kafka-clients 4.1.0, classic group protocol), run $(date -u +%Y-%m-%dT%H:%MZ)"
MSYS_NO_PATHCONV=1 docker exec sba-p7b3-kafka sh /tmp/exp-poll-timeout.sh 2>&1
rm -rf "$T"
