#!/bin/sh
# Part 7A (design-rate-limiter): a token bucket of 100 tokens with no refill, spent by 20
# concurrent clients making 20 attempts each (400 attempts). Run inside a throwaway Redis container:
#   docker run -d --rm --name sba7a-redis redis:8.2.3
#   docker cp rate-limiter-atomicity.sh sba7a-redis:/tmp/ && docker exec sba7a-redis sh /tmp/rate-limiter-atomicity.sh
#   docker stop sba7a-redis
# Case 1 reads with GET and writes with SET in two commands (read-modify-write in the client).
# Case 2 takes a token in one Lua script, which Redis runs atomically.
set -eu
CLIENTS=20
ATTEMPTS=20
SCRIPT='local t = tonumber(redis.call("GET", KEYS[1]) or "0") if t > 0 then redis.call("SET", KEYS[1], t - 1) return 1 end return 0'

run_case() {
  name=$1
  redis-cli SET bucket 100 > /dev/null
  rm -f /tmp/admitted.*
  i=0
  while [ $i -lt $CLIENTS ]; do
    (
      n=0; a=0
      while [ $n -lt $ATTEMPTS ]; do
        if [ "$name" = "get-then-set" ]; then
          t=$(redis-cli GET bucket)
          if [ "$t" -gt 0 ]; then redis-cli SET bucket $((t - 1)) > /dev/null; a=$((a + 1)); fi
        else
          r=$(redis-cli EVAL "$SCRIPT" 1 bucket)
          [ "$r" = "1" ] && a=$((a + 1))
        fi
        n=$((n + 1))
      done
      echo $a > /tmp/admitted.$i
    ) &
    i=$((i + 1))
  done
  wait
  total=0
  for f in /tmp/admitted.*; do total=$((total + $(cat "$f"))); done
  echo "$name: admitted $total of $((CLIENTS * ATTEMPTS)) attempts against 100 tokens; tokens left $(redis-cli GET bucket)"
}

echo "redis $(redis-server --version | sed 's/.*v=\([^ ]*\).*/\1/')"
for run in 1 2 3; do
  run_case get-then-set
  run_case lua-script
done
