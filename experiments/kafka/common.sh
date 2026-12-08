# sourced inside the container (sh)
K=/opt/kafka/bin
BS=localhost:9092
CP="/opt/kafka/libs/*:/tmp/cls"
W() { java -cp "$CP" Worker "$@"; }
mk() { $K/kafka-topics.sh --bootstrap-server $BS --create --topic "$1" --partitions "$2" >/dev/null; }
prod() { java -cp "$CP" Prod "$@" 2>/dev/null; }   # topic partition from to
members() { $K/kafka-consumer-groups.sh --bootstrap-server $BS --describe --group $1 --members --verbose 2>&1 | grep -v '^$'; }
lag() { $K/kafka-consumer-groups.sh --bootstrap-server $BS --describe --group $1 2>&1 | grep -v '^$' | cut -c1-120; }
now() { date +%s%3N; }
