# Lab 1: Linux and network diagnosis

**Goal.** Tell three failures apart from evidence, not from guesses:
- a name that does not resolve;
- a port where nothing listens;
- an application that is slow.

Then read the Linux mechanisms that make a container: namespaces and cgroups.

**Prerequisites.**
- the Academy lessons "Linux, shell, files and host tools", "Network addressing and transport" and "Network failure diagnosis and TLS";
- Docker running.

**Environment.** One Compose project, `sba-linux-network`, which runs:
- an API (Python, synthetic orders);
- three one-shot `curl` clients;
- a toolbox image with `dig`, `curl`, `ss`, `ps`, `top`, `free`, `df`, `du`, `awk` and `tcpdump`.

About 0.3 GB of memory and 0.3 GB of disk. Nothing leaves your machine except image downloads.

## Tasks

Run everything from the lab archive's root folder. `C` stands for the Compose command prefix:

```
C = docker compose -p sba-linux-network -f labs/01-linux-network/compose.yaml
```

1. **Start the API and run the clients.**
   - `C up -d --build --wait api`
   - then `C --profile clients run --rm client-orders`, and the same for `client-health` and `client-report`.

   Each prints a status line or a curl error. Note the exit codes, too (`echo $?`, or `$LASTEXITCODE` in PowerShell).

2. **Find the evidence, without changing anything yet.** From the toolbox (`C --profile debug run --rm toolbox bash`):
   - `cat /etc/resolv.conf`: which resolver do containers on this network use?
   - `dig orders-api` and `dig api`: compare the status lines (`NOERROR`, `NXDOMAIN`) and the answers;
   - `curl -v http://api:9090/health`: what does the TCP layer say?
   - `curl -sS -o /dev/null -w 'connect=%{time_connect} ttfb=%{time_starttransfer} total=%{time_total}\n' --max-time 5 http://api:8080/report`: where does the time go: before the connection, or after it?

3. **Look inside the API's namespaces.** The `debug` service must share the API container's network and PID namespaces; in the starter it does not. Fix that in `compose.yaml` (Compose: `network_mode` and `pid`). Then `C --profile debug run --rm debug bash`, and run:
   - `ss -ltn`: which ports are listening? One listener is not the API. Which address does it use, and what is it?
   - `ps -o pid,args`: what is PID 1 in this namespace?
   - `top -b -n 1 | head` and `free -m`: what do they report, and is that the container's limit or the VM's?
   - `docker compose ... exec api cat /sys/fs/cgroup/memory.max`: the API's memory limit, from its cgroup. Why does reading the same file in the debug container give a different number?

4. **Optional: watch the refusal on the wire.** In the isolated lab network only:

   ```
   C --profile debug run --rm --user 0 toolbox tcpdump -p -n -i eth0 -c 6 tcp port 9090
   ```

   Run it while `client-health` runs in another terminal. You see a SYN and an RST: the kernel refused the connection because no socket listens.

5. **Write `diagnosis.yaml`.** Give each client's classification and the decisive line of evidence. Record the measured values (resolver, ports, the other listener, memory limit, PID 1, the server-side wait for `/report`) exactly as you observed them.

6. **Fix `compose.yaml`** so that all three clients succeed:
   - publish the API's port on 127.0.0.1 only;
   - keep a fault fixed where it belongs: a name is fixed in DNS (a network alias) or in the client, a port in the client, a delay in the server's configuration.

7. **Verify:** `python lab.py verify linux-network`. **Clean up:** `python lab.py down linux-network`.

## What the checks look at

- All three clients answer `200`, and `/report` answers in under 0.5 s.
- The API's port is bound to 127.0.0.1 only. This is read with `docker compose port`.
- The debug container sees the API's listener and processes.
- Your classifications match the faults that were injected, and your evidence quotes the deciding output.
- Your measured values match the running system:
  - the resolver in `/etc/resolv.conf`;
  - the listeners in `ss`;
  - the cgroup file;
  - PID 1;
  - the original delay, within 0.4 s.

## Linux and Docker Desktop

On Linux, containers are processes on your kernel: `ps` on the host shows them, and the cgroup files are under `/sys/fs/cgroup` on the host. On Windows and macOS, Docker Desktop runs a small Linux VM, and the containers are processes in that VM. Two consequences:
- `top` and `free` inside a container show the VM's memory, not your PC's and not the container's limit. The limit is in the cgroup.
- `localhost` on your PC reaches a container only through a published port, which Docker Desktop forwards into the VM.

## Failure examples

- `curl: (6) Could not resolve host` is a DNS failure: no connection was attempted.
- `curl: (7) Failed to connect ... Connection refused` means the host answered, but nothing listens on that port.
- `curl: (28) Operation timed out` with a small `time_connect` means the connection worked and the server did not answer in time.

A refusal and a timeout are different. A firewall that drops packets produces a timeout before `time_connect`.

## Limitations

- The faults are deliberately simple and one-dimensional. Real incidents mix them; for example, DNS can be slow rather than failing.
- The network is a single Docker bridge network. Routing, NAT, MTU and TLS problems are not part of this lab; the Academy's networking lessons cover them.
- `tcpdump` runs as root in the toolbox, inside the lab's own isolated network only.

## Related in the Academy

- **Lessons:** "Network failure diagnosis and TLS", "Linux, shell, files and host tools", "Containers from Linux mechanisms".
- **Concepts:** DNS resolution, network failure diagnosis, container isolation.
