# Part 7B.1: network failure evidence from local containers

Date: 2026-12-12. Gaps: `GAP-NET-DIAGNOSIS-EVIDENCE` and `GAP-NET-POOL-METRICS` (narrowed). Kind of evidence: **Executed**, plus **Derived** for the pool arithmetic.

Used by:

- lesson `networking-failure-diagnosis-and-tls` (segments `evidence-table`, `dns-evidence`, `tcp-evidence`, `above-tcp`);
- questions `networking-transport-024`, `-025`, `-026` (exhibits) and `-027`;
- question `databases-ops-015` (arithmetic);
- concept `network-failure-diagnosis`.

## Environment

| Item       | Value                                                                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Host       | Windows 11, Docker server 29.8.2                                                                                                                         |
| Tool image | `p7b-tools:local`, built locally from `alpine:3.20` (Alpine 3.20.10); removed after the runs                                                             |
| Tools      | DiG 9.18.49, curl 8.14.1 (OpenSSL 3.3.7), iproute2 6.9.0 (`ss`), tcpdump 4.99.4 (libpcap 1.10.4), CoreDNS 1.11.1, nginx 1.26.3, Python 3.12.13, iptables |
| Network    | Private Docker bridge `p7b-net`, subnet 192.0.2.0/24                                                                                                     |
| Script     | `network-diagnosis.sh` in this folder; full output of the recorded run in `network-diagnosis.out.txt`                                                    |

The tool image's Dockerfile:

```
FROM alpine:3.20
RUN apk add --no-cache bind-tools curl tcpdump iproute2 openssl nginx coredns python3 iptables
```

## Addresses and sanitisation

The network was created in **192.0.2.0/24**, the TEST-NET-1 documentation range of RFC 5737, so the addresses in the outputs are the real addresses of the run and identify nothing outside it.

| Address     | Container      | Role                                                                         |
| ----------- | -------------- | ---------------------------------------------------------------------------- |
| 192.0.2.53  | `p7b-dns`      | CoreDNS                                                                      |
| 192.0.2.10  | `p7b-web`      | nginx reverse proxy                                                          |
| 192.0.2.20  | `p7b-slow`     | Python HTTP server that answers after 5 s                                    |
| 192.0.2.30  | `p7b-closed`   | No listener on 8080                                                          |
| 192.0.2.40  | `p7b-filtered` | `iptables -A INPUT -p tcp --dport 8080 -j DROP` in front of a running server |
| 192.0.2.100 | `p7b-client`   | Client, with `NET_ADMIN` and `NET_RAW` for tcpdump                           |

Two edits were made to the raw output in exhibits:

- TCP options were trimmed from tcpdump lines.
- The client address and port were removed from nginx log lines.
- Two section labels printed by the script (section 4 and step 5a) were corrected after the run, in the script and in `network-diagnosis.out.txt`; no tool output was changed.

DNS cookies and ephemeral ports are random per run.

## DNS isolation, and one deviation

- **The intended setup.** The client's `/etc/resolv.conf` contains only `nameserver 192.0.2.53`, and every container is started with `--dns 192.0.2.53`.
- **Zones.** CoreDNS serves `shop.test` from a zone file. It forwards `broken.test` only to 192.0.2.250, where nothing exists. It serves no other zone and has no upstream.
- **Deviation.** In the first two attempts of the script, before `--dns` was added, the client could not overwrite its bind-mounted `resolv.conf` (`cp` failed). It used Docker's embedded resolver, which forwards unknown names to the host's resolver. So a few lookups of names under the reserved `.test` domain (`nope.shop.test`, `api.broken.test`, `closed.shop.test`, `filtered.shop.test`, `api.shop.test`, `slow.shop.test`) may have left the machine through the host's normal resolver.
- **The recorded run.** It does not have this problem.
- **Other external traffic.** Building the tool image downloaded Alpine packages from the Alpine package mirror. There was no other external traffic.

## 1. DNS

| Case                | Command (inside `p7b-client`)                                         | Observed                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Name exists         | `dig @192.0.2.53 api.shop.test`                                       | `status: NOERROR`, `flags: qr aa rd`, `api.shop.test. 60 IN A 192.0.2.10`, `Query time: 0 msec`                                          |
| Name does not exist | `dig @192.0.2.53 nope.shop.test`                                      | `status: NXDOMAIN`, `flags: qr aa rd`, authority `shop.test. 3600 IN SOA ns.shop.test. admin.shop.test. 2026121201 7200 3600 1209600 60` |
| Upstream broken     | `dig @192.0.2.53 api.broken.test +tries=1 +time=15`                   | `status: SERVFAIL`, `flags: qr rd`, `Query time: 6010 msec`                                                                              |
| No server           | `dig @192.0.2.99 api.shop.test +tries=1 +time=2`                      | `;; communications error to 192.0.2.99#53: timed out`, `;; no servers could be reached`                                                  |
| Application view    | `curl -sS http://nope.shop.test/`, `curl -sS http://api.broken.test/` | both `curl: (6) Could not resolve host: …`, exit 6                                                                                       |

CoreDNS query log:

```
"A IN nope.shop.test. udp 55 false 1232" NXDOMAIN qr,aa,rd 104 0.000112908s
"A IN api.broken.test. udp 56 false 1232" - - 0 6.00221723s
```

Two details of the log:

- The SERVFAIL request is logged without a response code. Its duration is 6.0 s.
- curl then retried A and AAAA for `api.broken.test`, with 2 s each in the log.

## 2. TCP: refused versus dropped

curl:

```
*   Trying 192.0.2.30:8080...
* connect to 192.0.2.30 port 8080 from 192.0.2.100 port 41198 failed: Connection refused
* Failed to connect to closed.shop.test port 8080 after 0 ms: Could not connect to server
exit=7

*   Trying 192.0.2.40:8080...
* Connection timed out after 3002 milliseconds
exit=28
```

`ss -tan` in the client during a second connect to 192.0.2.40:

```
State    Recv-Q Send-Q Local Address:Port  Peer Address:Port
LISTEN   0      4096      127.0.0.11:40813      0.0.0.0:*
SYN-SENT 0      1        192.0.2.100:57056   192.0.2.40:8080
```

The `LISTEN` line on 127.0.0.11 is Docker's embedded DNS listener inside the container's namespace.

`tcpdump -nn -l -i eth0 'tcp port 8080 and (host 192.0.2.30 or host 192.0.2.40)'` in the client, with TCP options trimmed:

```
09:28:59.208260 IP 192.0.2.100.41198 > 192.0.2.30.8080: Flags [S], seq 2068528769, win 64240, length 0
09:28:59.208278 IP 192.0.2.30.8080 > 192.0.2.100.41198: Flags [R.], seq 0, ack 2068528770, win 0, length 0
09:28:59.353160 IP 192.0.2.100.36616 > 192.0.2.40.8080: Flags [S], seq 491985332, win 64240, length 0
09:29:00.385837 IP 192.0.2.100.36616 > 192.0.2.40.8080: Flags [S], seq 491985332, win 64240, length 0
09:29:02.509041 IP 192.0.2.100.57056 > 192.0.2.40.8080: Flags [S], seq 592262269, win 64240, length 0
09:29:03.585877 IP 192.0.2.100.57056 > 192.0.2.40.8080: Flags [S], seq 592262269, win 64240, length 0
09:29:05.663916 IP 192.0.2.100.57056 > 192.0.2.40.8080: Flags [S], seq 592262269, win 64240, length 0
7 packets received by filter
0 packets dropped by kernel
```

**The refusal.** The SYN to the closed port was answered by a reset 18 µs later.

**The dropped SYNs.** The SYNs to the filtered port were retransmitted with the same sequence number, about 1.03 s and then about 2.1 s after the first, with no reply. The first filtered attempt ended at curl's 3 s connect timeout. The second was the background attempt during which `ss` ran.

## 3. HTTP failures behind a working connection

nginx config: `location /slow { proxy_pass http://192.0.2.20:8080/; proxy_read_timeout 2s; }` and `location /down { proxy_pass http://192.0.2.30:8080/; }`.

| Request        | Observed                                                                              |
| -------------- | ------------------------------------------------------------------------------------- |
| `GET /health`  | `HTTP 200 in 0.000923s`                                                               |
| `GET /missing` | `HTTP 404 in 0.000816s`                                                               |
| `GET /down`    | `HTTP/1.1 502 Bad Gateway`, after `* Connected to api.shop.test (192.0.2.10) port 80` |
| `GET /slow`    | `HTTP 504 in 2.005149s`                                                               |

nginx error log, with the client address removed:

```
[error] 7#7: *3 connect() failed (111: Connection refused) while connecting to upstream, request: "GET /down HTTP/1.1", upstream: "http://192.0.2.30:8080/"
[error] 7#7: *5 upstream timed out (110: Operation timed out) while reading response header from upstream, request: "GET /slow HTTP/1.1", upstream: "http://192.0.2.20:8080/"
```

## 4. Timeouts on an established connection

`curl -sv --max-time 2 http://slow.shop.test:8080/`, exit 28. `--max-time` limits the whole transfer, not only the read:

```
* Connected to slow.shop.test (192.0.2.20) port 8080
> GET / HTTP/1.1
* Request completely sent off
* Operation timed out after 2001 milliseconds with 0 bytes received
```

Python `http.client.HTTPConnection(..., timeout=2)`:

```
connected after 0.002s
request sent
TimeoutError: timed out after 2.00s
```

## 5. Pool saturation

The client was a Python script with a pool of 2 `http.client` connections and a 1 s wait to borrow one. It made 5 concurrent calls to the 5 s service.

`ss -tan '( dport = :8080 )'` 2 s after the calls started:

```
State      Recv-Q Send-Q Local Address:Port  Peer Address:Port
ESTAB      0      0        192.0.2.100:49686   192.0.2.20:8080
FIN-WAIT-2 0      0        192.0.2.100:49674   192.0.2.20:8080
ESTAB      0      0        192.0.2.100:49678   192.0.2.20:8080
```

The `FIN-WAIT-2` socket is left over from section 4. The client closed it at its timeout while the server was still sleeping.

The calls:

```
call 2: FAILED after 1.00s: no connection available from pool (size=2, in use=2)
call 3: FAILED after 1.00s: no connection available from pool (size=2, in use=2)
call 4: FAILED after 1.00s: no connection available from pool (size=2, in use=2)
call 1: HTTP 200 after 5.00s
call 0: HTTP 200 after 5.00s
```

## 6. Pool sizing arithmetic (`pool-sizing.py`)

This section is **derived**: every input is a stated assumption of question `databases-ops-015`, and nothing was measured. Run with Python 3.11.2; the output is in `pool-sizing.out.txt`.

```
connections left for order-service: 200 - 3 - 28 = 169
now         :  6 pods x 20 = 120; during a rollout  8 pods x 20 = 160; fits in 169: True
planned     : 10 pods x 20 = 200; during a rollout 13 pods x 20 = 260; fits in 169: False
HPA maximum : 16 pods x 20 = 320; during a rollout 20 pods x 20 = 400; fits in 169: False
largest per-pod pool that fits the worst case: 169 // 20 = 8
Little's law: 3000 tx/s x 12 ms = 36 connections busy on average across the fleet
  per pod at 10 pods: 3.6; a pool of 8 leaves x2.2 headroom
PgBouncer (transaction mode): server connections for order-service <= 50 + 10 = 60; database total 60 + 28 + 3 = 91 of 200
  client connections to PgBouncer in the worst case 20 x 20 = 400 <= max_client_conn 1000: True
idle: NAT drops idle flows after 350 s; with a fixed pool idleTimeout (600 s) never retires connections, so one can sit idle up to maxLifetime 1800 s = 5.1 x the NAT timeout
  on borrow, HikariCP validates connections idle > 500 ms (validationTimeout 5 s): usual symptom is borrow delays or connectionTimeout errors
  a flow dropped mid-query can hang up to ~15.4 min (tcp_retries2 = 15) without a socket or query timeout
assertions hold
```

The 6-pod, pool-of-20 starting point matches `incident-hikari-pool-exhaustion`.

## Sources

| #   | Source                                                                                                      | Used for                                                   |
| --- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| S1  | dig manual page, BIND 9 (https://bind9.readthedocs.io/en/latest/manpages.html#dig-dns-lookup-utility)       | `+tries`, `+time`, header fields                           |
| S2  | curl manual page (https://curl.se/docs/manpage.html)                                                        | `--connect-timeout`, `--max-time`, exit codes 6, 7, 28, 60 |
| S3  | tcpdump manual page (https://www.tcpdump.org/manpages/tcpdump.1.html)                                       | flag notation `[S]`, `[R.]`                                |
| S4  | ss(8) (https://man7.org/linux/man-pages/man8/ss.8.html)                                                     | socket states                                              |
| S5  | RFC 1035 (https://www.rfc-editor.org/rfc/rfc1035), 4.1.1; RFC 2308 (https://www.rfc-editor.org/rfc/rfc2308) | RCODE 2 and 3; negative caching                            |
| S6  | RFC 9293 (https://www.rfc-editor.org/rfc/rfc9293), 3.5.2                                                    | reset in reply to a SYN for a closed port                  |
| S7  | nginx ngx_http_proxy_module (https://nginx.org/en/docs/http/ngx_http_proxy_module.html)                     | `proxy_read_timeout`                                       |
| S8  | HikariCP README; PgBouncer features and config; Linux ip-sysctl                                             | pool-sizing question; URLs in `databases-ops-015`          |

The sources were not fetched during this work, because no external access was allowed. Behavioural claims rest on the observed output; a reviewer should check the cited sections.

## Limits

- **Docker bridge network on one host.** It has no real latency, loss, MTU effects or middleboxes. A NAT gateway's idle timeout was **not** reproduced; it is stated arithmetic only.
- **Rejecting firewalls.** The filtered case used an iptables DROP rule. A firewall that rejects (sending a reset or ICMP) was not reproduced.
- **The pool.** It was a minimal Python pool, not HikariCP. The Hikari message format is quoted from the existing incident, not from a run here.
- **TLS** failures are recorded separately in `tls.md`.
