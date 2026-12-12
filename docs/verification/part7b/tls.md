# Part 7B.1: TLS certificate and mutual TLS failures against a local CA

Date: 2026-12-12. Gap: `GAP-NET-TLS-CERT-MTLS`. Kind of evidence: **Executed**.

Used by:

- lesson `networking-failure-diagnosis-and-tls` (segments `tls-where`, `worked-tls`, and the `evidence-table` row);
- question `networking-transport-028`.

## Environment

| Item     | Value                                                                                                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Host     | Windows 11, Docker server 29.8.2                                                                                                                                                                                                        |
| Image    | `p7b-tools:local` (Alpine 3.20.10; see `network-diagnosis.md` for its Dockerfile)                                                                                                                                                       |
| Tools    | OpenSSL 3.3.7 (7 Apr 2026), curl 8.14.1, nginx 1.26.3                                                                                                                                                                                   |
| Network  | Private Docker bridge `p7b-tls-net`, 198.51.100.0/24 (RFC 5737 TEST-NET-2). nginx at 198.51.100.10, client at 198.51.100.100                                                                                                            |
| DNS      | None. curl uses `--resolve api.shop.test:<port>:198.51.100.10`; `openssl s_client` uses `-connect 198.51.100.10:<port> -servername api.shop.test -verify_hostname api.shop.test`. Containers point `--dns` at an address with no server |
| Script   | `tls.sh` in this folder; full output of the recorded run in `tls.out.txt`                                                                                                                                                               |
| Material | All keys and certificates were generated for the run in a `p7b-tls-pki` volume and deleted with it. EC P-256 keys                                                                                                                       |

## Certificates (observed with `openssl x509 -noout -subject -issuer -startdate -enddate -ext subjectAltName`)

| File              | Subject              | Issuer               | Validity                                         | SAN                |
| ----------------- | -------------------- | -------------------- | ------------------------------------------------ | ------------------ |
| `ca.pem`          | CN=P7B Local Test CA | self                 | Dec 12 09:30:20 2026 to Jan 11 09:30:20 2027 GMT | —                  |
| `server.pem`      | CN=api.shop.test     | CN=P7B Local Test CA | Dec 12 2026 to Dec 19 2026                       | DNS:api.shop.test  |
| `wrongname.pem`   | CN=www.other.test    | CN=P7B Local Test CA | Dec 12 2026 to Dec 19 2026                       | DNS:www.other.test |
| `expired.pem`     | CN=api.shop.test     | CN=P7B Local Test CA | **Jan 1 2025 to Feb 1 2025**                     | DNS:api.shop.test  |
| `client.pem`      | CN=orders-worker     | CN=P7B Local Test CA | Dec 12 2026 to Dec 19 2026                       | DNS:orders-worker  |
| `rogueclient.pem` | CN=orders-worker     | CN=P7B Rogue CA      | Dec 12 2026 to Dec 19 2026                       | DNS:orders-worker  |

**How the expired certificate was made.** OpenSSL 3.3's `x509 -req` cannot set past dates. The expired certificate was therefore issued with `openssl ca -startdate 20250101000000Z -enddate 20250201000000Z` and a minimal CA config. The client clock during the run was `Sat Dec 12 09:30:25 UTC 2026`.

nginx terminates TLS on four ports, all with server name `api.shop.test`:

- 8443: valid certificate;
- 8444: `wrongname.pem`;
- 8445: `expired.pem`;
- 8446: valid certificate plus `ssl_client_certificate /pki/ca.pem; ssl_verify_client on;`.

## Observed output

### 0. Valid (`--cacert ca.pem`, port 8443)

```
* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / x25519 / id-ecPublicKey
*  subject: CN=api.shop.test
*  expire date: Dec 19 09:30:20 2026 GMT
*  subjectAltName: host "api.shop.test" matched cert's "api.shop.test"
*  issuer: CN=P7B Local Test CA
*  SSL certificate verify ok.
< HTTP/1.1 200 OK
```

s_client: `depth=1 CN=P7B Local Test CA verify return:1`, `depth=0 CN=api.shop.test verify return:1`, `Verification: OK`, `Verify return code: 0 (ok)`.

### 1. Untrusted chain (no `--cacert`, port 8443)

```
curl: (60) SSL certificate problem: unable to get local issuer certificate
exit=60

depth=0 CN=api.shop.test
verify error:num=20:unable to get local issuer certificate
verify error:num=21:unable to verify the first certificate
issuer=CN=P7B Local Test CA
Verification error: unable to verify the first certificate
Verify return code: 21 (unable to verify the first certificate)
```

### 2. Name mismatch (port 8444)

```
curl: (60) SSL: no alternative certificate subject name matches target hostname 'api.shop.test'
exit=60

depth=0 CN=www.other.test
verify error:num=62:hostname mismatch
depth=1 CN=P7B Local Test CA
verify return:1
Verification error: hostname mismatch
Verify return code: 62 (hostname mismatch)
```

### 3. Expired (port 8445)

```
curl: (60) SSL certificate problem: certificate has expired
exit=60

depth=0 CN=api.shop.test
verify error:num=10:certificate has expired
   v:NotBefore: Jan  1 00:00:00 2025 GMT; NotAfter: Feb  1 00:00:00 2025 GMT
Verification error: certificate has expired
Verify return code: 10 (certificate has expired)
```

In cases 1 to 3, `s_client` still completed the handshake (`New, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384`): it reports verification errors and carries on. curl aborts.

### 4. Mutual TLS (port 8446)

| Client                               | curl result                                                                   |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| no certificate                       | `HTTP 400`, exit 0, `<title>400 No required SSL certificate was sent</title>` |
| certificate from `P7B Rogue CA`      | `HTTP 400`, exit 0, `The SSL certificate error`                               |
| certificate from `P7B Local Test CA` | `mTLS ok, client CN=orders-worker`, exit 0                                    |

What `s_client` received with no client certificate:

```
Acceptable client certificate CA names
CN=P7B Local Test CA
Verify return code: 0 (ok)
```

nginx error log, info level, with the client address removed:

```
[info] 7#7: *9 client sent no required SSL certificate while reading client request headers
[info] 7#7: *10 client SSL certificate verify error: (21:unable to verify the first certificate) while reading client request headers
```

## What it shows

- **Each failure has its own verify error.**
  - untrusted issuer: 20, then 21;
  - name mismatch: 62;
  - expiry: 10.
  - curl reports each as exit 60, before any HTTP.
- **The name is checked against the SAN.** The `wrongname` chain verified (depth 1 returned 1). Only the name failed.
- **Where TLS terminates decides where the client certificate is checked.** Here nginx terminates TLS and checks it. With `ssl_verify_client on`, nginx completed the TLS 1.3 handshake and reported a missing or untrusted client certificate as **HTTP 400**, not as a handshake alert. Its info-level log says which case it was.

## Sources

| #   | Source                                                                                                                                                                  | Used for                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| S1  | RFC 5280 (https://www.rfc-editor.org/rfc/rfc5280): 4.1.2.5 Validity, 4.2.1.6 Subject Alternative Name, 6 Path Validation                                                | expiry, SAN, chain                                |
| S2  | RFC 8446 (https://www.rfc-editor.org/rfc/rfc8446): 4.2.4 Certificate Authorities (optional CA list), 4.3.2 Certificate Request, 4.4.2 Certificate                       | the server's CA list; an empty client Certificate |
| S3  | OpenSSL 3.3 openssl-s_client (https://docs.openssl.org/3.3/man1/openssl-s_client/) and openssl-verify (https://docs.openssl.org/3.3/man1/openssl-verification-options/) | verify error codes, `-verify_hostname`            |
| S4  | curl manual page (https://curl.se/docs/manpage.html)                                                                                                                    | `--cacert`, `--cert`, `--resolve`, exit code 60   |
| S5  | nginx ngx_http_ssl_module (https://nginx.org/en/docs/http/ngx_http_ssl_module.html)                                                                                     | `ssl_verify_client`, error processing (400 pages) |

The repository's `tls-handshake` concept cites RFC 9846 as obsoleting RFC 8446. The sections cited here are the RFC 8446 ones. None of the sources were fetched during this work; a reviewer should check them.

## Limits

- **Missing intermediate.** A server that omits an intermediate certificate was not reproduced. The lesson says so where it mentions it.
- **Other servers.** Behaviour of servers other than nginx 1.26.3 was not tested. Some abort the handshake on a missing client certificate instead of answering with HTTP 400.
- **Other cases not tested:** revocation (CRL, OCSP), TLS version or cipher mismatches, and client-side Java trust stores.
