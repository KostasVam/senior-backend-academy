# Request lifecycle: round trips measured locally

Versions: nginx 1.26.3 and OpenSSL 3.3.7 (alpine:3.20 container, Docker 29.8.2), curl 8.14.1 (Schannel) on Windows 11, Node v24.14.0 for the delay proxy.
Run: `bash run.sh` (needs Docker; pulls alpine and installs nginx once; all traffic is local). Output in `output.txt`.

Method: Docker Desktop's kernel has no `tc netem` ("Specified qdisc kind is unknown"), so `delayproxy.cjs` delays every chunk by 20 ms in each direction (40 ms RTT for data). The kernel completes the TCP handshake with the proxy immediately, so the SYN/SYN-ACK round trip is not delayed and was NOT measured (that one is document-based: RFC 9293). nginx is forced to TLS 1.2 only (port 8443) or TLS 1.3 only (8444), tickets and session cache off, so every handshake is a full one.

| Measurement (40 ms RTT, 3 runs) | Result | Visualizer |
|---|---|---|
| plain HTTP request to first byte | 43 to 52 ms | 1 RTT (0.5 + 0.5): matches |
| TLS 1.3 handshake (`appconnect - connect`) | 49 to 58 ms | 1 RTT (40 ms) plus about 10 to 20 ms crypto: matches round trips |
| TLS 1.2 handshake | 89 to 101 ms | 2 RTT (80 ms) plus 10 to 20 ms crypto: matches round trips |
| first byte after handshake | about 42 ms | 1 RTT: matches |
| keep-alive, 3 requests on one connection (server header `X-Requests-On-Connection` 1, 2, 3) | 2nd and 3rd: `connect=0`, `appconnect=0`, 41 ms | skips TCP and TLS: matches (HTTP and TLS 1.3) |

Confirms: TLS 1.3 = 1 RTT, TLS 1.2 = 2 RTT (RFC 8446 section 2, RFC 5246 section 7.3), keep-alive reuse. Differs only by handshake CPU time (about 10 to 20 ms), which the model leaves out and the entry now lists.
Not tested: DNS (no resolver delay; modelled from the definition of a cache miss), TCP handshake timing, pool exhaustion (pure arithmetic: the model's totals and the 159 ms wait were re-derived by hand from the config and are unit-tested), slow start, packet loss, HTTP/2 and HTTP/3. Note: `-o /dev/null` makes this Windows curl close the connection (no reuse); the script uses `-o nul`.
