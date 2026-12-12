# Runs inside the apache/kafka:4.1.0 container (see run.sh next to this file).
# Shows the producer-side size check that stalls the relay in incident-outbox-publishing-stall.
#  (a) a 1,872,275-byte JSON value with a 12-byte key, default max.request.size, compression lz4
#  (b) the same with compression none
#  (c) max.request.size raised to 4 MiB, topic max.message.bytes left at its default:
#      (c1) the compressible JSON payload, lz4      (c2) an incompressible payload of the same size, lz4
K=/opt/kafka/bin; BS=localhost:9092
$K/kafka-topics.sh --bootstrap-server $BS --create --topic order-events-x --partitions 1 >/dev/null 2>&1
$K/kafka-configs.sh --bootstrap-server $BS --entity-type topics --entity-name order-events-x --describe --all 2>/dev/null | grep -E "^ *max.message.bytes"
# JSON-like payload of exactly 1,872,275 bytes (repeated line items: compresses well)
mkjson() { awk -v n=1872275 'BEGIN{ s="{\"orderId\":\"ord-90417332\",\"lines\":["; i=0;
  while (length(s) < n-200) { s = s sprintf("{\"sku\":\"SKU-%06d\",\"qty\":%d,\"price\":\"%d.%02d\"},", i, i%7+1, i%90+10, i%100); i++ }
  s = s "{\"sku\":\"END\"}]"; while (length(s) < n-1) s = s " "; s = s "}"; printf "%s", s }'; }
mkrand() { head -c 1404207 /dev/urandom | base64 -w0 | head -c 1872275; }
send() { # $1 label, $2 payload file, extra producer props after
  label=$1; f=$2; shift 2
  echo "--- $label: value $(wc -c < $f) bytes, key 12 bytes, $*"
  { printf 'ord-90417332|'; cat $f; printf '\n'; } | $K/kafka-console-producer.sh --bootstrap-server $BS --topic order-events-x \
     --property parse.key=true --property key.separator='|' "$@" 2>&1 | grep -oE "(Error|ERROR|WARN).{0,40}|org.apache.kafka.common.errors.[A-Za-z]+: .{0,200}" | sort -u
  echo "log end offset: $($K/kafka-get-offsets.sh --bootstrap-server $BS --topic order-events-x 2>/dev/null)"
}
mkjson > /tmp/json.txt; mkrand > /tmp/rand.txt
send "(a) json, lz4, default max.request.size" /tmp/json.txt --compression-codec lz4
send "(b) json, none, default max.request.size" /tmp/json.txt --compression-codec none
send "(c1) json, lz4, max.request.size=4194304" /tmp/json.txt --compression-codec lz4 --producer-property max.request.size=4194304
send "(c2) random, lz4, max.request.size=4194304" /tmp/rand.txt --compression-codec lz4 --producer-property max.request.size=4194304
