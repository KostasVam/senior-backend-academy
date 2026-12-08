# usage (Git Bash, from repo root): sh experiments/kafka/run.sh exp2-crash-before-commit.sh
for f in experiments/kafka/common.sh experiments/kafka/$1; do MSYS_NO_PATHCONV=1 docker cp $f sba-kafka:/tmp/; done
MSYS_NO_PATHCONV=1 docker exec sba-kafka sh /tmp/$1 2>&1 | cut -c1-150
