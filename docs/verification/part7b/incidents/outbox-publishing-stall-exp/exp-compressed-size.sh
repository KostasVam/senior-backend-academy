# Runs inside the apache/kafka:4.1.0 container after exp-record-too-large.sh (reuses /tmp/json.txt and /tmp/rand.txt).
# Topic with max.message.bytes = 4 MiB, so both payloads are accepted; the partition size on disk shows the
# compressed batch size the broker compares with max.message.bytes.
K=/opt/kafka/bin; BS=localhost:9092
for kind in json rand; do  # --compression-codec is used because the console producer overrides compression.type from it
  t=size2-$kind
  $K/kafka-topics.sh --bootstrap-server $BS --create --topic $t --partitions 1 --config max.message.bytes=4194304 >/dev/null 2>&1
  { printf 'ord-90417332|'; cat /tmp/$kind.txt; printf '\n'; } | $K/kafka-console-producer.sh --bootstrap-server $BS --topic $t \
     --property parse.key=true --property key.separator='|' --compression-codec lz4 \
     --producer-property max.request.size=4194304 2>&1 | grep -oE "org.apache.kafka.common.errors.[A-Za-z]+: .{0,160}" | sort -u
  sleep 1
  echo "$kind (value $(wc -c < /tmp/$kind.txt) bytes, lz4): log end offset $($K/kafka-get-offsets.sh --bootstrap-server $BS --topic $t 2>/dev/null), partition size on disk $($K/kafka-log-dirs.sh --bootstrap-server $BS --describe --topic-list $t 2>/dev/null | grep -oE '"size":[0-9]+' | head -1)"
done
