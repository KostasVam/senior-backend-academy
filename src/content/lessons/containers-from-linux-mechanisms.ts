import { defineLessons } from '../define'

/**
 * Part 7E, section "Linux mechanisms and containers": what a container is in kernel terms, where
 * its limits and resource use can be read, what PID 1 owes the rest of the container, and how
 * Docker Desktop's Linux VM changes what you see. It builds on os-kernel-signals-and-scheduling
 * (namespaces and cgroups in one paragraph, signals, PID 1 and exec, cpu.max and throttling),
 * processes-threads-and-jvm-memory (the JVM memory budget) and linux-shell-files-and-host-tools
 * (streams, free, load), and does not repeat them. Every file value shown is constructed and says
 * so. The executable practice is labs 1 and 2 of the cloud-platform-lab project, which have not
 * been run for this lesson.
 */
export default defineLessons([
  {
    id: 'containers-from-linux-mechanisms',
    title: 'Containers from Linux mechanisms: namespaces, cgroups and PID 1',
    objectives: [
      { concept: 'container-isolation', objective: 'iso-namespaces' },
      { concept: 'container-isolation', objective: 'iso-cgroups' },
      { concept: 'container-isolation', objective: 'iso-cgroup-evidence' },
      { concept: 'container-isolation', objective: 'iso-pid1-duties' },
    ],
    level: 3,
    prerequisites: ['process', 'kernel-user-space', 'unix-signals', 'file-descriptor', 'cpu-scheduling', 'host-resource-monitoring'],
    minutes: 70,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['process', 'kernel-user-space', 'unix-signals', 'file-descriptor', 'cpu-scheduling', 'host-resource-monitoring'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: what two containers on one host share',
        items: [{ kind: 'question', id: 'infra-containers-012' }],
      },
      {
        id: 'namespaces-in-practice',
        type: 'explanation',
        title: 'A container is a process with its own namespaces',
        depths: {
          refresher: [
            '- A container is one or more host processes. The runtime creates them with **new namespaces**, puts them in a **cgroup** and gives them a root filesystem made from the image.',
            '- Linux has eight namespace types: cgroup, IPC, network, mount, PID, time, user and UTS. Docker gives a container its own set of most of them by default.',
            '- `/proc/<pid>/ns/` holds one link per namespace. Two processes are in the same namespace when the links show the same inode number.',
            '- `docker exec` starts a new process **inside** the existing namespaces of a container. Compose can make one container join another’s network or PID namespace (`network_mode: "service:api"`, `pid: "service:api"`).',
            '- What a tool shows depends on the namespaces it runs in: `ps` in a container sees only its PID namespace, `ss` only its network namespace.',
          ].join('\n'),
          foundational: [
            'The kernel lesson described a container in one sentence: a process isolated by namespaces and limited by cgroups. This lesson makes that concrete enough to debug with.',
            '',
            'When you run `docker run orders-api:3.2`, the runtime asks the kernel for a new process and, at the same moment, for new **namespaces** for it. Each namespace type wraps one kind of global resource, so that the processes inside see their own copy. The `namespaces(7)` page lists eight types:',
            '',
            '- **PID**: process ids. The first process is PID 1 here, and other processes of the host are invisible.',
            '- **Network**: interfaces, routing table, ports. `localhost` and port 8080 inside belong to this namespace only.',
            '- **Mount**: the mount table. The image layers and any volumes are mounted here and nowhere else.',
            '- **UTS**: host name. **IPC**: System V IPC and POSIX message queues. **User**: user and group ids. **Cgroup**: the view of the cgroup hierarchy. **Time**: boot and monotonic clocks.',
            '',
            'Nothing else makes it a container. There is still one kernel, and the process is still a process of the host. On a Linux host, `ps` outside the container shows it, with a different PID from the 1 it has inside.',
            '',
            'Two consequences matter for debugging. First, **every tool answers for the namespaces it runs in**. `ss -ltn` inside the API container lists the API’s listening sockets; the same command in another container lists that container’s. Second, you can **join** namespaces on purpose. `docker exec` runs a new program inside all namespaces of a running container. Compose’s `network_mode: "service:api"` and `pid: "service:api"` start a debugging container that shares the API’s network and process view, so a toolbox image can inspect an application image that has no tools. Lab 1 of the cloud-platform-lab project asks you to do exactly that.',
            '',
            '**Common misconceptions.** A container is not a lightweight virtual machine with its own kernel. `localhost` is not shared between containers unless they share a network namespace. And a tool that "shows nothing" inside a container may simply be looking at a namespace that has nothing to show.',
          ].join('\n'),
          mechanism: [
            '**Creating and joining.** Namespaces are created with `clone(2)` or `unshare(2)` flags such as `CLONE_NEWPID` and `CLONE_NEWNET`, and joined with `setns(2)`. A runtime does both: it creates them for the first process and joins them for `docker exec`.',
            '',
            '**Identity.** Each entry in `/proc/<pid>/ns/` is a symbolic link whose content is the type and an inode number, for example `net:[4026532575]`. The `namespaces(7)` page states that two processes are in the same namespace when the device and inode numbers of their links are the same. That is how you prove that a debug container really shares the API’s network namespace.',
            '',
            '**PID namespaces nest.** The host sees every container process with a host PID; the container sees its own numbering. `docker inspect --format "{{.State.Pid}}" <container>` gives the host PID of the container’s PID 1, which is the entry point for host-side tools on a Linux host.',
          ].join('\n'),
          production: [
            '- **Debug from a sidecar, not by adding tools to the image.** Join the namespaces of the target container with a toolbox, or use `kubectl debug` on Kubernetes.',
            '- **Read the namespace before reading the output.** Note where a command ran before you trust what it says about ports, processes or memory.',
            '- **Treat namespaces as visibility, not security.** They do not stop a kernel exploit; least privilege and patched hosts still matter.',
          ].join('\n'),
        },
        simplifications: [
          'User namespaces and rootless containers are named but not explained; Docker does not enable user namespace remapping by default.',
          'The time namespace is listed for completeness; it rarely matters for backend services.',
        ],
      },
      {
        id: 'cgroup-files',
        type: 'explanation',
        title: 'Where a container’s limits and usage live: cgroup v2 files',
        depths: {
          refresher: [
            '- Each container gets a **cgroup**, a directory of control files. With cgroup v2 and Docker’s default private cgroup namespace, the container sees its own cgroup at `/sys/fs/cgroup`.',
            '- `-m 512m` becomes `memory.max` (in bytes). `--cpus 1.5` becomes `cpu.max` = `150000 100000`: 150 ms of CPU time per 100 ms period. `--pids-limit` becomes `pids.max`.',
            '- `memory.current` is the cgroup’s total usage, **including page cache**. `memory.stat` splits it (`anon`, `file`, `inactive_file`, …).',
            '- `memory.events` counts `max` (usage about to exceed the limit), `oom` (allocation about to fail) and `oom_kill` (processes killed).',
            '- `docker stats` shows usage **minus** `inactive_file` on cgroup v2, so it is lower than `memory.current`.',
            '- `docker inspect` `State.OOMKilled` is true when **a process** in the container was OOM-killed since the last start, which need not be PID 1.',
          ].join('\n'),
          foundational: [
            'The kernel lesson introduced cgroups as the mechanism behind CPU and memory limits. In practice you meet them as **files**. On cgroup v2, every cgroup is a directory, and its settings and statistics are small text files in it. Docker creates one cgroup per container and, by default on current versions, gives the container a private cgroup namespace, so inside the container that directory appears as `/sys/fs/cgroup` itself. `cat /sys/fs/cgroup/memory.max` inside a container therefore prints that container’s own limit.',
            '',
            '**Memory.** The run flag `-m 512m` (Compose: `mem_limit: 512m`) is written to `memory.max` as 536870912 bytes. `memory.current` is the total memory the cgroup uses, and the kernel documentation says the controller tracks page cache as well as anonymous memory. `memory.stat` breaks it down: `anon` is memory such as heaps and stacks, `file` is cached file data. When usage reaches `memory.max`, the kernel first tries to reclaim, mostly cache. If it cannot reduce usage, it invokes the **OOM killer inside the cgroup**, which kills a process of the group with `SIGKILL`. `memory.events` keeps the count: `max` for the times usage was about to go over the boundary, `oom` for the times an allocation was about to fail, `oom_kill` for the processes killed. Unless the cgroup sets `memory.oom.group`, only the chosen process dies.',
            '',
            '**CPU.** `--cpus 1.5` becomes `cpu.max` with the value `150000 100000`: the group may use 150,000 µs of CPU time in every 100,000 µs period. `cpu.stat` reports `nr_periods`, `nr_throttled` and `throttled_usec`. The kernel lesson explained throttling; here the point is where to read it.',
            '',
            '**What Docker shows.** `docker stats` reads the same cgroup. The Docker CLI reference states that on Linux it reports memory usage as total usage minus cache, and that on cgroup v2 the cache is the `inactive_file` value. So `MEM USAGE` is lower than `memory.current`, and neither is the number `free` prints. `docker inspect` adds the lifecycle view: `State.OOMKilled` is defined by the Engine API as whether a process within the container was killed for memory since the container last started, and `RestartCount` and `State.StartedAt` say whether the container itself stopped. A worker killed inside a container that keeps running sets the flag without any restart.',
            '',
            '**Common misconceptions.** The cgroup limit is not visible through `free` or `top`: they read `/proc/meminfo`, which shows the whole machine. Page cache is not "free" from the cgroup’s point of view: it counts in `memory.current`, although it is reclaimable. And `OOMKilled: true` does not prove the container restarted.',
          ].join('\n'),
          mechanism: [
            '**Reclaim before kill.** The `memory.max` text in the kernel documentation says the OOM killer is invoked when usage reaches the limit *and can’t be reduced*. Inactive file pages are the cheapest to reclaim, which is why Docker subtracts them for its display. A container can sit near its limit for hours with a large cache and never be killed, and another can be killed with a small cache because its anonymous memory grew.',
            '',
            '**`memory.high`.** A second, softer boundary throttles the group and forces reclaim when crossed; the kernel documentation says going over it never invokes the OOM killer. The `-m` flag of `docker run` corresponds to the hard limit, `memory.max`.',
            '',
            '**Swap.** On a host with swap, `docker run -m 300m` without `--memory-swap` lets the container use as much swap as memory, 600 MB in total in Docker’s own example. A container that "should" have been killed at its limit may instead slow down while swapping.',
            '',
            '**Group kills.** `memory.oom.group` makes the kernel kill all processes of the cgroup together. The kubelet sets it by default for containers on cgroup v2 nodes unless `singleProcessOOMKill` is enabled, so the same multi-process container can lose one worker under plain Docker and restart as a whole on Kubernetes.',
          ].join('\n'),
          production: [
            '- **Alert on `oom_kill`, not only on restarts.** A process manager inside the container hides OOM kills of its workers from restart counts.',
            '- **Track anonymous memory for leaks** and the total for headroom; a rising `anon` with a flat cache is the signature of a leak.',
            '- **Read throttling from `cpu.stat`** before raising a CPU limit or blaming the code.',
            '- **Quote the number with its source.** "540 MiB in docker stats" and "700 MiB in memory.current" can both be true at once.',
          ].join('\n'),
        },
        simplifications: [
          'Only the cgroup v2 interface is described. cgroup v1 uses different file names and the Docker CLI uses a different cache field there.',
          'The OOM killer’s choice of victim is described as "a process of the group"; the scoring is not covered.',
          'The path of a container’s cgroup on the host depends on the cgroup driver and is not given; `/proc/<pid>/cgroup` of the container’s process shows it.',
          'I/O controllers and pressure stall information are left out.',
        ],
      },
      {
        id: 'where-to-read',
        type: 'diagram',
        title: 'Which number answers which question',
        purpose:
          'Notice that each question has its own source, and that several plausible sources answer a different question. The last two rows are the ones that most often mislead.',
        exhibit: {
          id: 'container-evidence-sources',
          kind: 'table',
          title: 'Where to read a container’s limits and resource use (cgroup v2)',
          columns: ['Question', 'Where to read it', 'What it means'],
          rows: [
            ['What is the memory limit?', '`memory.max` in the container’s cgroup', 'Bytes, or `max` for no limit. Set by `-m` or `mem_limit`.'],
            ['How much memory does the kernel count?', '`memory.current`', 'Total usage of the group, page cache included. This is compared with `memory.max`.'],
            ['How much did the program itself allocate?', '`anon` in `memory.stat`', 'Anonymous memory such as heaps and stacks. Its trend shows leaks.'],
            ['Was anything OOM-killed?', '`oom_kill` in `memory.events`; `State.OOMKilled` in `docker inspect`', 'Processes killed in this cgroup; the flag covers any process since the last start.'],
            ['Did the container itself restart?', '`RestartCount` and `State.StartedAt` in `docker inspect`', 'A killed worker leaves both unchanged.'],
            ['Is the CPU limit slowing it down?', '`cpu.max`; `nr_throttled` and `throttled_usec` in `cpu.stat`', 'Quota per period, and how often and how long the group was held.'],
            ['What does `docker stats` show?', 'The CLI’s `MEM USAGE`', 'Total usage minus `inactive_file`: lower than `memory.current`.'],
            ['What do `free` and `top` show inside the container?', '`/proc/meminfo`', 'The host’s memory, or the Linux VM’s on Docker Desktop. Not the container’s limit.'],
          ],
          caption: 'Read the container’s own cgroup for limits and usage, and docker inspect for its lifecycle.',
        },
        alt: 'A table with eight rows and three columns: the question, where to read it, and what it means. The memory limit is in memory.max, in bytes, set by -m or mem_limit. The memory the kernel counts is memory.current, the total including page cache, compared with memory.max. What the program allocated is anon in memory.stat, whose trend shows leaks. Whether anything was OOM-killed is in oom_kill in memory.events and in State.OOMKilled of docker inspect, which covers any process since the last start. Whether the container itself restarted is in RestartCount and State.StartedAt, which a killed worker leaves unchanged. Whether the CPU limit slows it down is in cpu.max and in nr_throttled and throttled_usec of cpu.stat. docker stats shows total usage minus inactive_file, lower than memory.current. free and top inside the container read /proc/meminfo and show the host, or the Linux VM on Docker Desktop, not the container limit.',
      },
      {
        id: 'worked-memory-reading',
        type: 'worked-example',
        title: 'Worked example: is this container about to be OOM-killed?',
        problem:
          'An alert says the `catalog-api` container uses "88% of its memory". You read its cgroup files (values constructed for this example): `memory.max` 1073741824; `memory.current` 943718400; in `memory.stat`, `anon` 629145600, `file` 283115520 and `inactive_file` 209715200; in `memory.events`, `oom_kill 0`. Decide what the container really uses, what `docker stats` would show, and whether this is urgent.',
        assumptions: [
          'The host uses cgroup v2 and the values were read at one moment inside the container.',
          '1 MiB = 1,048,576 bytes.',
          'The alert divides `memory.current` by `memory.max`.',
        ],
        steps: [
          {
            text: 'Convert the limit and the total: 1,073,741,824 / 1,048,576 = 1024 MiB, and 943,718,400 / 1,048,576 = 900 MiB. 900 / 1024 is about 88%, which is where the alert’s figure comes from.',
            why: 'Before judging an alert, reproduce its number from the source. Here it is the kernel’s total, page cache included.',
            state: 'limit 1024 MiB · memory.current 900 MiB (87.9%)',
          },
          {
            text: 'Split the total with `memory.stat`: `anon` = 629,145,600 bytes = 600 MiB, `file` = 283,115,520 bytes = 270 MiB, of which `inactive_file` = 209,715,200 bytes = 200 MiB.',
            why: 'Anonymous memory is what the program allocated and cannot be dropped without swapping. File cache is reclaimable, and inactive cache is reclaimed first.',
            state: 'anon 600 · file 270 (inactive 200) · other 30 MiB',
          },
          {
            text: 'Compute what `docker stats` shows: total usage minus `inactive_file`.',
            why: 'The Docker CLI reference defines this calculation for cgroup v2. It is the figure a colleague will quote from their terminal.',
            learnerCompletes: true,
            state: '900 − 200 = 700 MiB of 1024 MiB (68.4%)',
          },
          {
            text: 'Check `memory.events`: `oom_kill 0`, so nothing has been killed. The kernel could reclaim most of the 270 MiB of cache before it had to kill anything.',
            why: 'The kill only happens when usage reaches the limit and cannot be reduced. The counters show whether that has happened.',
            state: 'no kills · about 200 MiB of easily reclaimable cache',
          },
        ],
        result:
          'The container is not about to be killed. The 88% includes 270 MiB of file cache, 200 MiB of it inactive; `docker stats` would show 700 MiB (68%). What deserves a trend line is `anon` at 600 MiB, and an alert on `oom_kill` would catch a real kill.',
        incorrectApproach: {
          approach: 'Run `free -m` inside the container to confirm, and raise the limit because "used" is high there too.',
          whyItFails:
            '`free` reads `/proc/meminfo`, which describes the host or the Docker Desktop VM, not the container. Its numbers have nothing to do with this cgroup’s limit, and raising the limit treats page cache as if it were demand.',
        },
        next: { kind: 'question', id: 'infra-containers-028' },
      },
      {
        id: 'apply-docker-stats',
        type: 'application',
        title: 'Application: the figure docker stats shows',
        item: { kind: 'question', id: 'infra-containers-028' },
      },
      {
        id: 'transfer-oom-worker',
        type: 'transfer',
        title: 'Transfer: OOMKilled is true and nothing restarted',
        item: { kind: 'question', id: 'infra-containers-025' },
        shift:
          'The kill hits a worker process inside a container that keeps running, so the evidence has to be read from cgroup counters and the flag’s exact definition rather than from a container exit.',
      },
      {
        id: 'pid1-and-streams',
        type: 'explanation',
        title: 'What PID 1 owes the container, and where its output goes',
        depths: {
          refresher: [
            '- PID 1 receives only the signals it has a **handler** for, even when they come from the host; `SIGKILL` and `SIGSTOP` from outside are the exceptions. This holds with the exec form too.',
            '- `docker stop` sends the stop signal (`SIGTERM` unless `STOPSIGNAL` or `--stop-signal` says otherwise), waits 10 seconds by default and then sends `SIGKILL`. Compose’s `stop_grace_period` also defaults to 10 seconds.',
            '- Orphaned processes are re-parented to PID 1, which must reap them, or they stay as zombies. When PID 1 exits, the kernel kills every other process of the namespace.',
            '- `--init` (Compose `init: true`) runs a small init as PID 1 that forwards signals and reaps processes.',
            '- Check a process’s signal handling in `/proc/<pid>/status`: `SigCgt` is the mask of caught signals.',
            '- The runtime connects PID 1’s descriptors 1 and 2 to its log collector. `docker logs` shows standard output and standard error; files written inside the container do not appear there.',
          ].join('\n'),
          foundational: [
            'The kernel lesson showed the classic failure: a shell script is PID 1, the JVM is its child, and `SIGTERM` never reaches the JVM. The fix there was `exec`. Two more duties of PID 1 explain the remaining cases.',
            '',
            '**The handler rule applies to the application too.** The `pid_namespaces(7)` page says that only signals for which the init process has established a handler can be sent to it, from inside the namespace and from ancestor namespaces alike; `SIGKILL` and `SIGSTOP` sent from an ancestor are forcibly delivered. So a program that is correctly PID 1 but **relies on the default action** of `SIGTERM` ignores it. A JVM installs a handler and is fine. The default handlers the Python documentation lists are for `SIGPIPE` (ignored) and `SIGINT` (turned into `KeyboardInterrupt`); `SIGTERM` keeps its default action, so a Python program started in exec form, with no handler of its own, sits through `docker stop` until the 10-second timeout ends in `SIGKILL` and exit code 137. You can see this without reading code: `SigCgt` in `/proc/1/status` is a hexadecimal mask of caught signals, and the bit for signal 15 is not set.',
            '',
            '**PID 1 inherits orphans.** When a process’s parent dies, the kernel re-parents it to the init process of its PID namespace. A terminated child stays in the process table as a **zombie** (state `Z`) until its parent collects its exit status. An application that never expected to be an init process may never collect them, and zombies accumulate if the program starts helpers that start their own children. And when PID 1 itself exits, the kernel kills every other process in the namespace with `SIGKILL`: the container ends when its first process ends.',
            '',
            '**An init process covers both.** `docker run --init`, or `init: true` in Compose, makes a small init (Docker’s `docker-init`) PID 1. It forwards signals to the application, which is then an ordinary process with ordinary default actions, and it reaps orphans. It does not make a shutdown graceful: only a handler in the application can finish in-flight work.',
            '',
            '**Streams.** PID 1’s standard output and standard error are descriptors that the runtime connects to its logging. `docker logs` shows the command’s standard output and standard error; the default `json-file` driver stores them and, by default, does not rotate them. Official images such as nginx point their log files at `/dev/stdout` and `/dev/stderr` for this reason. A service that writes its log to a file inside the container writes into the writable layer instead, where `docker logs` cannot see it and the file disappears with the container.',
            '',
            '**Common misconceptions.** The exec form does not guarantee a clean stop; a handler does. An init process does not make the application graceful. And a log file inside a container is neither collected nor kept.',
          ].join('\n'),
          mechanism: [
            '**Why the host cannot help.** `docker stop` sends the signal from outside the container’s PID namespace, which is an ancestor namespace. For ancestors the same handler rule applies, except for `SIGKILL` and `SIGSTOP`, so the runtime has no polite way to stop a PID 1 without a handler.',
            '',
            '**Reading `SigCgt`.** The masks in `/proc/<pid>/status` have bit *n − 1* set for signal *n*. `SIGTERM` is 15, so a process that catches it has bit 14, the value `0x4000`, set in `SigCgt`.',
            '',
            '**Delivery mode of logs.** Docker’s default log delivery is blocking: output goes directly from the container to the driver. The non-blocking mode buffers messages per container (1 MB by default) and drops new ones when the buffer is full. A slow remote log driver can therefore either slow the application or lose lines, depending on the mode.',
          ].join('\n'),
          production: [
            '- **Test stopping, not only starting.** A CI step that runs `docker stop` and asserts a short duration and an exit code other than 137 catches both the shell-wrapper and the missing-handler case.',
            '- **Give every service a `SIGTERM` handler** that stops accepting work, finishes or hands back in-flight work, and exits within the grace period.',
            '- **Use an init process** when the application starts child processes, or when you cannot add a handler.',
            '- **Log to standard output and standard error**, and configure rotation (Docker recommends the `local` driver) on hosts that keep logs locally.',
          ].join('\n'),
        },
        simplifications: [
          'Signal masks, real-time signals and handler safety rules are left out.',
          'Logging drivers other than json-file and local are not compared.',
          'Kubernetes adds its own termination sequence; the kernel lesson covers it.',
        ],
      },
      {
        id: 'apply-sigterm-diagnosis',
        type: 'application',
        title: 'Application: diagnosing a container that ignores docker stop',
        item: { kind: 'question', id: 'infra-containers-023' },
      },
      {
        id: 'docker-desktop',
        type: 'explanation',
        title: 'The same container on Docker Desktop',
        depths: {
          refresher: [
            '- On Windows and macOS, Docker Desktop runs the Docker Engine in a **lightweight Linux VM**. Every container is a process of that VM’s kernel.',
            '- Cgroup files inside the container still show the container’s limits. `free` and `top` show the VM.',
            '- The PC reaches a container only through a **published port**: Docker Desktop’s backend listens on the port on the PC and forwards into the VM.',
            '- The VM has its own memory limit (Docker Desktop settings; with the WSL 2 backend, WSL’s configuration), which all containers share.',
            '- Bind mounts from the Windows or macOS file system cross into the VM and are slower than named volumes.',
          ].join('\n'),
          foundational: [
            'Everything above assumes a Linux host, where containers are processes of the host kernel and `ps` on the host lists them. Docker Desktop adds a layer. Its documentation says it runs the Docker Engine inside a lightweight Linux virtual machine, and the container’s network interface connects to a bridge inside that VM. Linux containers on a Windows or Mac laptop are processes of the VM, and Windows or macOS see only the VM.',
            '',
            'Three things follow for diagnosis. **Limits** are still cgroup files, now in the VM’s kernel, so when the VM runs cgroup v2 (`docker info` shows the version), `cat /sys/fs/cgroup/memory.max` in the container reads the same as on a server. With the WSL 2 backend the version depends on WSL: Docker Desktop 4.16 and 4.17 (early 2023) added cgroup v2 as an opt-in through WSL’s `.wslconfig`, and WSL 2.5.1 (March 2025) removed cgroup v1 support, so only older set-ups still show cgroup v1 file names. **System-wide tools** describe the VM: `free -m` in a container reports the VM’s memory, which is neither the laptop’s RAM nor the container’s limit, and Windows Task Manager shows the VM rather than your Java process. **Networking from the PC** works through published ports: Docker Desktop’s backend process listens on the port on the PC and routes the connection to the container inside the VM, which is why `localhost:8080` works only with `-p`.',
            '',
            'The VM itself is limited. Docker Desktop’s resource settings give it a share of the PC’s memory (50% by default for its own VM; with the WSL 2 backend the limits are configured in WSL), and every container competes for that, whatever its own limit. File sharing adds overhead too: Docker’s settings documentation says databases and caches perform much better in a named volume inside the VM than in a bind mount from the PC’s file system.',
            '',
            '**Common misconception.** A container on Docker Desktop is not a Windows or macOS process. Measure it through the cgroup files and Docker’s own tools, not the PC’s.',
          ].join('\n'),
          production: [
            '- **Use a laptop to check behaviour, not performance.** Limits, kills, signals and health checks behave as on a server; latency and I/O do not.',
            '- **Read the cgroup files** when a number matters; they mean the same thing on Docker Desktop, in a kind node and on a server.',
            '- **Put database data in named volumes** on Docker Desktop.',
          ].join('\n'),
        },
        simplifications: [
          'Docker Desktop on Linux also uses a VM; Docker Engine installed directly on Linux does not. Only the Windows and macOS cases are described.',
          'The networking and file-sharing implementations differ by platform and are not covered.',
        ],
      },
      {
        id: 'recall-docker-desktop',
        type: 'recall',
        title: 'Recall: what a container looks like on Docker Desktop',
        item: { kind: 'question', id: 'infra-containers-029' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A container is a host process with its own namespaces (PID, network, mount and more), a cgroup and a root filesystem from its image. Tools answer for the namespaces they run in, and you can join them to debug.',
          'Limits and usage are cgroup v2 files: `memory.max`, `memory.current`, `memory.stat`, `memory.events`, `cpu.max`, `cpu.stat`. Inside the container they are at `/sys/fs/cgroup`.',
          '`memory.current` includes page cache. `docker stats` subtracts `inactive_file`. `free` and `top` show the host or the VM, never the limit.',
          'At the limit the kernel reclaims first, then kills a process of the cgroup. `oom_kill` and `State.OOMKilled` can record a kill while the container keeps running.',
          'PID 1 receives only signals it handles, even from the host. A program that relies on the default action of `SIGTERM` ignores `docker stop` until `SIGKILL`.',
          'PID 1 inherits orphans and must reap them; an init process (`--init`, `init: true`) forwards signals and reaps, but only a handler makes shutdown graceful.',
          'Output for the platform goes to standard output and standard error; files written in the container are not logs anyone collects.',
          'On Docker Desktop, containers are processes of a Linux VM: cgroup files still tell the truth, published ports are the way in, and the VM’s own limits apply to all containers.',
        ],
      },
    ],
    completion: {
      attempt: ['quick-check', 'apply-docker-stats', 'transfer-oom-worker', 'apply-sigterm-diagnosis', 'recall-docker-desktop'],
    },
    resources: [
      { kind: 'lesson', id: 'os-kernel-signals-and-scheduling' },
      { kind: 'lesson', id: 'processes-threads-and-jvm-memory' },
      { kind: 'lesson', id: 'linux-shell-files-and-host-tools' },
      { kind: 'primer', id: 'infrastructure/containers' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '47eced9e8ae017b5',
      limitations:
        "Part 7E. Second-model review in two rounds against fetched Docker, Compose, Docker Desktop, kernel cgroup v2, man7, Python and Spring Boot docs and the Debian dash sources; arithmetic and line numbers recomputed. Round 2 re-checked each round-1 correction at its source and fixed further overstatements. No human review.",
    },
  },
])
