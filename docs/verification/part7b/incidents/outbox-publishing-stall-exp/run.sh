#!/bin/sh
# usage (Git Bash, from repo root), with the container from kafka-rebalance-loop-exp/run.sh running:
#   docker run -d --name sba-p7b3-kafka apache/kafka:4.1.0
#   sh docs/verification/part7b/incidents/outbox-publishing-stall-exp/run.sh > docs/verification/part7b/incidents/outbox-publishing-stall-exp/exp-record-too-large.out.txt
D=docs/verification/part7b/incidents/outbox-publishing-stall-exp
MSYS_NO_PATHCONV=1 docker cp "$D/exp-record-too-large.sh" sba-p7b3-kafka:/tmp/
echo "# Kafka image apache/kafka:4.1.0 (broker and kafka-clients 4.1.0), run $(date -u +%Y-%m-%dT%H:%MZ)"
MSYS_NO_PATHCONV=1 docker exec sba-p7b3-kafka sh /tmp/exp-record-too-large.sh 2>&1
