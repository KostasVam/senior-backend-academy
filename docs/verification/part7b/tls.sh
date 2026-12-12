#!/usr/bin/env bash
# Part 7B.1: TLS failures from a local CA: untrusted chain, name mismatch, expired certificate, mTLS.
# Throwaway containers p7b-tls-*, network 198.51.100.0/24 (RFC 5737 documentation range), no DNS at all:
# curl uses --resolve and openssl s_client connects to the address with -servername.
# Needs the local image p7b-tools:local (see network-diagnosis.md for its Dockerfile).
set -u
export MSYS_NO_PATHCONV=1
NET=p7b-tls-net; IMG=p7b-tools:local; SUB=198.51.100; WEB=$SUB.10; CLIENT=$SUB.100; VOL=p7b-tls-pki
cleanup() { docker rm -f p7b-tls-web p7b-tls-client >/dev/null 2>&1; docker volume rm $VOL >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1; }
cleanup
docker network create --subnet $SUB.0/24 $NET >/dev/null
docker volume create $VOL >/dev/null

echo '== create the PKI (all keys and certificates are throwaway, generated now)'
docker run --rm -v $VOL:/pki -w /pki $IMG sh -e -c '
openssl version
q() { "$@" 2>/dev/null; }
# Local test CA, and a second "rogue" CA that nobody trusts.
q openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout ca.key -out ca.pem -days 30 -subj "/CN=P7B Local Test CA"
q openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout rogue.key -out rogue.pem -days 30 -subj "/CN=P7B Rogue CA"
leaf() { # name cn san signer [extra x509 args]
  q openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout $1.key -out $1.csr -subj "/CN=$2"
  printf "subjectAltName=%s\nextendedKeyUsage=%s\n" "$3" "$5" > $1.ext
  q openssl x509 -req -in $1.csr -CA $4.pem -CAkey $4.key -CAcreateserial -days 7 -extfile $1.ext -out $1.pem
}
leaf server   api.shop.test   DNS:api.shop.test   ca    serverAuth
leaf wrongname www.other.test DNS:www.other.test  ca    serverAuth
leaf client   orders-worker   DNS:orders-worker   ca    clientAuth
leaf rogueclient orders-worker DNS:orders-worker  rogue clientAuth
# An expired server certificate: openssl ca accepts explicit start and end dates.
mkdir -p db && : > db/index.txt && echo 1000 > db/serial
cat > ca.cnf <<EOF
[ca]
default_ca = local
[local]
dir = /pki/db
database = /pki/db/index.txt
serial = /pki/db/serial
new_certs_dir = /pki/db
certificate = /pki/ca.pem
private_key = /pki/ca.key
default_md = sha256
policy = any
copy_extensions = none
[any]
commonName = supplied
[ext]
subjectAltName = DNS:api.shop.test
extendedKeyUsage = serverAuth
EOF
q openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout expired.key -out expired.csr -subj "/CN=api.shop.test"
q openssl ca -batch -config ca.cnf -extensions ext -startdate 20250101000000Z -enddate 20250201000000Z -in expired.csr -out expired.pem -notext
for c in ca server wrongname expired client rogueclient; do
  echo "-- $c.pem"; openssl x509 -in $c.pem -noout -subject -issuer -startdate -enddate -ext subjectAltName 2>/dev/null | grep -v "X509v3 Subject Alternative Name"
done
chmod 644 *.key'

cat > /dev/null <<'NOTE'
nginx: one server block per case. TLS terminates at nginx; behind it, traffic would be plain HTTP.
NOTE
NGINX='worker_processes 1; error_log stderr info; events { worker_connections 64; }
http { access_log off;
  ssl_protocols TLSv1.2 TLSv1.3;
  server { listen 8443 ssl; server_name api.shop.test; ssl_certificate /pki/server.pem;    ssl_certificate_key /pki/server.key;    location / { return 200 "valid\n"; } }
  server { listen 8444 ssl; server_name api.shop.test; ssl_certificate /pki/wrongname.pem; ssl_certificate_key /pki/wrongname.key; location / { return 200 "wrong name\n"; } }
  server { listen 8445 ssl; server_name api.shop.test; ssl_certificate /pki/expired.pem;   ssl_certificate_key /pki/expired.key;   location / { return 200 "expired\n"; } }
  server { listen 8446 ssl; server_name api.shop.test; ssl_certificate /pki/server.pem;    ssl_certificate_key /pki/server.key;
           ssl_client_certificate /pki/ca.pem; ssl_verify_client on;
           location / { return 200 "mTLS ok, client $ssl_client_s_dn\n"; } }
}'
docker run -d --name p7b-tls-web --network $NET --ip $WEB --dns $SUB.53 -v $VOL:/pki:ro -e NGINX="$NGINX" $IMG \
  sh -c 'printf "%s" "$NGINX" > /tmp/nginx.conf && exec nginx -c /tmp/nginx.conf -g "daemon off;"' >/dev/null
docker run -d --name p7b-tls-client --network $NET --ip $CLIENT --dns $SUB.53 -v $VOL:/pki:ro $IMG sleep 3600 >/dev/null
sleep 2
c() { docker exec p7b-tls-client sh -c "$1"; }
R="--resolve api.shop.test:8443:$WEB --resolve api.shop.test:8444:$WEB --resolve api.shop.test:8445:$WEB --resolve api.shop.test:8446:$WEB"
S() { # port, extra s_client args
  c "openssl s_client -connect $WEB:$1 -servername api.shop.test -verify_hostname api.shop.test $2 </dev/null 2>&1 \
     | grep -E '^(depth=|verify error|verify return|Verification|Verify return code|Peer certificate|subject=|issuer=|   v:NotBefore|Protocol|New, |[0-9A-F]+:error)' | sed -E 's/^[0-9A-F]+:error/error/'"
}

echo; echo '##### 0. valid: trusted CA given, right name, in date'
c "curl -sv --cacert /pki/ca.pem $R https://api.shop.test:8443/ 2>&1 | grep -E '^\* (SSL connection|Server certificate|.*subject:|.*issuer:|.*expire date|.*SSL certificate verify|.*subjectAltName)|^< HTTP|^valid'"
S 8443 "-CAfile /pki/ca.pem"

echo; echo '##### 1. untrusted chain: the client does not have the local CA'
c "curl -sS $R https://api.shop.test:8443/; echo exit=\$?"
S 8443 ""

echo; echo '##### 2. name mismatch: certificate for www.other.test served for api.shop.test'
c "curl -sS --cacert /pki/ca.pem $R https://api.shop.test:8444/; echo exit=\$?"
S 8444 "-CAfile /pki/ca.pem"

echo; echo '##### 3. expired certificate'
c "date -u"
c "curl -sS --cacert /pki/ca.pem $R https://api.shop.test:8445/; echo exit=\$?"
S 8445 "-CAfile /pki/ca.pem"

echo; echo '##### 4. mTLS'
echo '== 4a. no client certificate'
c "curl -sS --cacert /pki/ca.pem $R https://api.shop.test:8446/ -o /tmp/b -w 'HTTP %{http_code}\n'; echo exit=\$?; grep -o '<title>.*</title>' /tmp/b; grep -o '<center>[^<]*No required[^<]*</center>' /tmp/b"
echo '== 4b. client certificate from a CA the server does not trust'
c "curl -sS --cacert /pki/ca.pem --cert /pki/rogueclient.pem --key /pki/rogueclient.key $R https://api.shop.test:8446/ -o /tmp/b -w 'HTTP %{http_code}\n'; echo exit=\$?; grep -o '<center>[^<]*certificate[^<]*</center>' /tmp/b"
echo '== 4c. client certificate from the trusted CA'
c "curl -sS --cacert /pki/ca.pem --cert /pki/client.pem --key /pki/client.key $R https://api.shop.test:8446/; echo exit=\$?"
echo '== 4d. s_client with no client certificate: what the server asks for'
c "openssl s_client -connect $WEB:8446 -servername api.shop.test -CAfile /pki/ca.pem </dev/null 2>&1 | grep -E -A2 '^Acceptable client certificate CA names|^Verify return code|^Protocol'"
echo '== 4e. nginx error log'
docker logs p7b-tls-web 2>&1 | grep -E 'client sent no required SSL certificate|client SSL certificate verify error' | sed -E 's/^[0-9/]+ [0-9:]+ //; s/, client: [0-9.]+//; s/, server: .*//'

cleanup
echo '== cleaned up'
