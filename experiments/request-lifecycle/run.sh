#!/bin/bash
# TLS 1.2 vs 1.3 handshake round trips and keep-alive, measured with host curl against nginx in Docker,
# through a Node delay proxy (20 ms each way = 40 ms RTT for data). netem is not available in Docker Desktop's kernel here.
set +e
export MSYS_NO_PATHCONV=1
SRV=sba-rl-srv
trap 'docker rm -f $SRV >/dev/null 2>&1; kill $P1 $P2 $P3 2>/dev/null' EXIT
docker rm -f $SRV >/dev/null 2>&1 || true
docker run -d --name $SRV -p 127.0.0.1:18080:8080 -p 127.0.0.1:18443:8443 -p 127.0.0.1:18444:8444 alpine:3.20 sleep 600 >/dev/null
docker exec $SRV sh -c 'apk add -q nginx openssl >/dev/null 2>&1; mkdir -p /etc/ssl/t /run/nginx
openssl req -x509 -newkey rsa:2048 -nodes -keyout /etc/ssl/t/k.pem -out /etc/ssl/t/c.pem -subj /CN=shop.example.test -days 2 >/dev/null 2>&1
cat > /etc/nginx/http.d/default.conf <<CONF
server { listen 8443 ssl; ssl_certificate /etc/ssl/t/c.pem; ssl_certificate_key /etc/ssl/t/k.pem; ssl_protocols TLSv1.2; ssl_session_tickets off; ssl_session_cache off; keepalive_timeout 30s; location / { add_header X-Requests-On-Connection \$connection_requests always; return 200 "ok\n"; } }
server { listen 8444 ssl; ssl_certificate /etc/ssl/t/c.pem; ssl_certificate_key /etc/ssl/t/k.pem; ssl_protocols TLSv1.3; ssl_session_tickets off; ssl_session_cache off; keepalive_timeout 30s; location / { add_header X-Requests-On-Connection \$connection_requests always; return 200 "ok\n"; } }
server { listen 8080; keepalive_timeout 30s; location / { add_header X-Requests-On-Connection \$connection_requests always; return 200 "ok\n"; } }
CONF
nginx'
docker exec $SRV nginx -v 2>&1; docker exec $SRV openssl version; curl -V | head -1
node delayproxy.cjs 28080 18080 20 & P1=$!; node delayproxy.cjs 28443 18443 20 & P2=$!; node delayproxy.cjs 28444 18444 20 & P3=$!
sleep 1
F='connect=%{time_connect} appconnect=%{time_appconnect} starttransfer=%{time_starttransfer} total=%{time_total}\n'
C="curl -sk --ssl-no-revoke -o nul -w"
echo "--- direct, no delay (baseline, TLS 1.3)"; $C "$F" --tlsv1.3 https://127.0.0.1:18444/
echo "--- plain HTTP via proxy: starttransfer-connect should be ~1 RTT = 40 ms"; for i in 1 2 3; do $C "$F" http://127.0.0.1:28080/; done
echo "--- TLS 1.2 via proxy: appconnect-connect should be ~2 RTT = 80 ms"; for i in 1 2 3; do $C "$F" --tlsv1.2 --tls-max 1.2 https://127.0.0.1:28443/; done
echo "--- TLS 1.3 via proxy: appconnect-connect should be ~1 RTT = 40 ms"; for i in 1 2 3; do $C "$F" --tlsv1.3 https://127.0.0.1:28444/; done
echo "--- keep-alive: three URLs in one curl process; header shows how many requests the server has seen on the connection"
for u in "http://127.0.0.1:28080/" "https://127.0.0.1:28444/"; do
  echo "$u"
  curl -sk --ssl-no-revoke -D - -o nul -w "$F" $u -D - -o nul -w "$F" $u -D - -o nul -w "$F" $u | grep -Ei "X-Requests|connect="
done
