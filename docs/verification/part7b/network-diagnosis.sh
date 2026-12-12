#!/usr/bin/env bash
# Part 7B.1: telling DNS, TCP, HTTP, pool and timeout failures apart from evidence.
# Everything runs on one private Docker network in the documentation range 192.0.2.0/24 (RFC 5737).
# No container queries a public resolver: the client's resolv.conf points only at a local CoreDNS.
# Needs the local image p7b-tools:local (see network-diagnosis.md for its Dockerfile).
set -u
export MSYS_NO_PATHCONV=1
NET=p7b-net; IMG=p7b-tools:local; SUB=192.0.2
DNS=$SUB.53; WEB=$SUB.10; SLOW=$SUB.20; CLOSED=$SUB.30; FILT=$SUB.40; CLIENT=$SUB.100
ALL="p7b-dns p7b-web p7b-slow p7b-closed p7b-filtered p7b-client"
TMP=$(mktemp -d)
# docker cp is a Windows program under Git Bash: give it a Windows-style path.
TMPW=$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")

cleanup() { docker rm -f $ALL >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1; }
cleanup
docker network create --subnet $SUB.0/24 $NET >/dev/null

# ---- configuration files -------------------------------------------------------------
cat > $TMP/Corefile <<EOF
shop.test:53 {
    file /etc/coredns/shop.test.db
    log
}
broken.test:53 {
    # The only upstream for this zone does not exist, so CoreDNS answers SERVFAIL.
    forward . $SUB.250
    log
}
EOF
cat > $TMP/shop.test.db <<EOF
\$ORIGIN shop.test.
@        3600 IN SOA ns.shop.test. admin.shop.test. 2026121201 7200 3600 1209600 60
@        3600 IN NS  ns.shop.test.
ns         60 IN A   $DNS
api        60 IN A   $WEB
slow       60 IN A   $SLOW
closed     60 IN A   $CLOSED
filtered   60 IN A   $FILT
EOF
cat > $TMP/nginx.conf <<EOF
worker_processes 1;
error_log stderr warn;
events { worker_connections 64; }
http {
    access_log /dev/stdout;
    server {
        listen 80;
        location = /health { return 200 "ok\n"; }
        location /slow { proxy_pass http://$SLOW:8080/; proxy_read_timeout 2s; }
        location /down { proxy_pass http://$CLOSED:8080/; }
    }
}
EOF
cat > $TMP/slow.py <<'EOF'
import http.server, time
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        time.sleep(5)
        self.send_response(200); self.end_headers(); self.wfile.write(b'slow ok\n')
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('', 8080), H).serve_forever()
EOF
cat > $TMP/pool.py <<'EOF'
# A client-side connection pool of 2 connections, as an application pool would be, and 5 concurrent calls.
import http.client, queue, threading, time
POOL, WAIT = 2, 1.0
pool = queue.Queue()
for _ in range(POOL):
    pool.put(http.client.HTTPConnection('slow.shop.test', 8080, timeout=10))
def call(i):
    t = time.monotonic()
    try:
        c = pool.get(timeout=WAIT)
    except queue.Empty:
        print(f'call {i}: FAILED after {time.monotonic()-t:.2f}s: no connection available from pool (size={POOL}, in use={POOL})', flush=True)
        return
    try:
        c.request('GET', '/'); r = c.getresponse(); r.read()
        print(f'call {i}: HTTP {r.status} after {time.monotonic()-t:.2f}s', flush=True)
    except Exception as e:
        c.close(); print(f'call {i}: {type(e).__name__}: {e}', flush=True)
    finally:
        pool.put(c)
ts = [threading.Thread(target=call, args=(i,)) for i in range(5)]
[t.start() for t in ts]; [t.join() for t in ts]
EOF
cat > $TMP/readtimeout.py <<'EOF'
# An application-level read timeout: the connection succeeds, the response does not arrive in time.
import http.client, socket, time
t = time.monotonic()
c = http.client.HTTPConnection('slow.shop.test', 8080, timeout=2)
c.connect(); print(f'connected after {time.monotonic()-t:.3f}s', flush=True)
c.request('GET', '/'); print('request sent', flush=True)
try:
    c.getresponse()
except (socket.timeout, TimeoutError) as e:
    print(f'{type(e).__name__}: {e} after {time.monotonic()-t:.2f}s', flush=True)
EOF
echo "nameserver $DNS" > $TMP/resolv.conf

# ---- containers ------------------------------------------------------------------------
# Alpine has no /etc/coredns directory, so create it in a tiny wrapper.
docker create --name p7b-dns --network $NET --dns $DNS --ip $DNS $IMG sh -c 'mkdir -p /etc/coredns && cp /cfg/* /etc/coredns/ && exec coredns -conf /etc/coredns/Corefile' >/dev/null
docker cp $TMPW/. p7b-dns:/cfg >/dev/null
docker start p7b-dns >/dev/null

docker create --name p7b-web --network $NET --dns $DNS --ip $WEB $IMG nginx -c /cfg/nginx.conf -g 'daemon off;' >/dev/null
docker cp $TMPW/. p7b-web:/cfg >/dev/null; docker start p7b-web >/dev/null

docker create --name p7b-slow --network $NET --dns $DNS --ip $SLOW $IMG python3 /cfg/slow.py >/dev/null
docker cp $TMPW/. p7b-slow:/cfg >/dev/null; docker start p7b-slow >/dev/null

# A host with nothing listening on 8080: the kernel answers a SYN with RST.
docker run -d --name p7b-closed --network $NET --dns $DNS --ip $CLOSED $IMG sleep 3600 >/dev/null
# A host whose firewall silently drops SYNs to 8080 (iptables in a container we own, NET_ADMIN only).
docker run -d --name p7b-filtered --network $NET --dns $DNS --ip $FILT --cap-add NET_ADMIN $IMG sh -c \
  'iptables -A INPUT -p tcp --dport 8080 -j DROP && python3 -m http.server 8080' >/dev/null

docker create --name p7b-client --network $NET --dns $DNS --ip $CLIENT --cap-add NET_ADMIN --cap-add NET_RAW $IMG sleep 3600 >/dev/null
docker cp $TMPW/. p7b-client:/cfg >/dev/null; docker start p7b-client >/dev/null
docker exec p7b-client sh -c 'cat /cfg/resolv.conf > /etc/resolv.conf && cat /etc/resolv.conf'
sleep 3
c() { docker exec p7b-client sh -c "$1"; }

echo '== versions'
c 'cat /etc/alpine-release; dig -v 2>&1; curl --version | head -1; ss -V; tcpdump --version 2>&1 | head -1; coredns -version | head -1; nginx -v 2>&1'
docker exec p7b-filtered iptables -S INPUT

echo; echo '##### 1. DNS'
echo '== 1a. dig: a name that exists'
c "dig @$DNS api.shop.test +noall +comments +answer +stats | grep -v '^;; WHEN'"
echo '== 1b. dig: a name that does not exist (NXDOMAIN)'
c "dig @$DNS nope.shop.test +noall +comments +authority | grep -v '^;; WHEN'"
echo '== 1c. dig: a zone whose upstream is broken (SERVFAIL)'
c "dig @$DNS api.broken.test +tries=1 +time=15 +noall +comments +stats | grep -v '^;; WHEN'"
echo '== 1d. dig: no DNS server at the address (no answer at all)'
c "dig @$SUB.99 api.shop.test +tries=1 +time=2" 2>&1 | grep -v '^;; WHEN'
echo '== 1e. curl through the system resolver: NXDOMAIN and SERVFAIL look the same to the application'
c "curl -sS -o /dev/null http://nope.shop.test/; echo exit=\$?"
c "curl -sS -o /dev/null http://api.broken.test/; echo exit=\$?"
echo '== 1f. CoreDNS query log'
docker logs p7b-dns 2>&1 | grep -vE '^(\.|CoreDNS|linux/)' | sed -E 's/:[0-9]{4,5} - / - /' | head -12

echo; echo '##### 2. TCP: refused versus filtered (tcpdump in the client, NET_ADMIN on a container we own)'
docker exec -d p7b-client sh -c "timeout 12 tcpdump -nn -l -i eth0 'tcp port 8080 and (host $CLOSED or host $FILT)' > /tmp/td.txt 2>/tmp/td.err"
sleep 2
echo '== 2a. curl -sv to a port with nothing listening'
c "curl -sv --connect-timeout 3 http://closed.shop.test:8080/ 2>&1; echo exit=\$?"
echo '== 2b. curl -sv to a port whose SYNs are dropped'
c "curl -sv --connect-timeout 3 http://filtered.shop.test:8080/ 2>&1; echo exit=\$?"
echo '== 2c. ss -tan while a connect to the filtered port is in progress'
docker exec -d p7b-client sh -c 'curl -s --connect-timeout 5 http://filtered.shop.test:8080/ >/dev/null'
sleep 1.5
c 'ss -tan'
sleep 6
echo '== 2d. tcpdump output for 2a and 2b'
c 'cat /tmp/td.txt; tail -2 /tmp/td.err'

echo; echo '##### 3. HTTP failures behind a working connection (nginx reverse proxy)'
echo '== 3a. healthy'
c "curl -sS -o /dev/null -w 'HTTP %{http_code} in %{time_total}s\n' http://api.shop.test/health"
echo '== 3b. 404 from nginx itself'
c "curl -sS -o /dev/null -w 'HTTP %{http_code} in %{time_total}s\n' http://api.shop.test/missing"
echo '== 3c. upstream refuses: nginx answers 502'
c "curl -sv http://api.shop.test/down 2>&1 | grep -E '^(\*|<|>) ' | grep -vE 'Accept|User-Agent|Content-Type|Content-Length|Server:|Date:|Connection:'"
echo '== 3d. upstream too slow for proxy_read_timeout 2s: nginx answers 504'
c "curl -sS -o /dev/null -w 'HTTP %{http_code} in %{time_total}s\n' http://api.shop.test/slow"
echo '== 3e. nginx error log for 3c and 3d'
docker logs p7b-web 2>&1 | grep -E '\[error\]' | sed -E 's/^[0-9/]+ [0-9:]+ //; s/ client: .*, server/, server/' | head -4

echo; echo '##### 4. Timeouts on an established connection: curl total-time limit and a Python read timeout'
echo '== 4a. curl --max-time 2 against the slow service'
c "curl -sv --max-time 2 http://slow.shop.test:8080/ > /tmp/o4 2>&1; echo exit=\$?; grep -E '^\*|^> GET|^curl' /tmp/o4"
echo '== 4b. Python http.client with timeout=2'
c 'python3 /cfg/readtimeout.py'

echo; echo '##### 5. Pool saturation: 2 pooled connections, 5 concurrent calls, 1 s to get a connection'
docker exec -d p7b-client sh -c 'python3 /cfg/pool.py > /tmp/pool.txt 2>&1'
sleep 2
echo '== 5a. ss -tan during the calls (only the pooled connections exist; no SYN-SENT socket)'
c "ss -tan '( dport = :8080 )'"
sleep 10
echo '== 5b. the calls'
c 'cat /tmp/pool.txt'

cleanup; rm -rf "$TMP"
echo '== cleaned up'
