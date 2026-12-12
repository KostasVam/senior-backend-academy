"""Part 7B, P7B.4: run QuoteStarvation.java on JDK 21 in each configuration and record the output.

For each run: start the program, keep every line it prints (with a wall-clock prefix), and for
the runs marked with dumps take successive thread dumps at fixed offsets after the "ready" line
(jstack -l, then jcmd Thread.print -l, then jstack -l). The program exits by itself after 30 s;
the process is killed in a finally block in any case. Each dump is stored twice: untrimmed, as the
tool printed it (<name>-dumpN-<tool>-raw.txt, the source for anything the trimmed copy leaves out,
such as a "Found one Java-level deadlock" section at the end), and trimmed to the header line and
the "quote-worker-" threads (<name>-dumpN-<tool>.txt); nothing inside a kept thread block is changed.

    python capture.py <output-dir>

JDK_HOME defaults to the Temurin 21 install; M2_REPO to the local Maven repository that holds
HikariCP 7.1.0, H2 2.5.252 and slf4j-api 2.0.17.
"""
import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
JDK = Path(os.environ.get('JDK_HOME', r'C:\Program Files\Eclipse Adoptium\jdk-21.0.5.11-hotspot'))
M2 = Path(os.environ.get('M2_REPO', r'E:\dev\.m2\repository'))
CP = os.pathsep.join(
    str(M2 / p)
    for p in (
        'com/zaxxer/HikariCP/7.1.0/HikariCP-7.1.0.jar',
        'com/h2database/h2/2.5.252/h2-2.5.252.jar',
        'org/slf4j/slf4j-api/2.0.17/slf4j-api-2.0.17.jar',
    )
)
# name: (mode, workers, base rate, burst rate, dump offsets in seconds after "ready")
RUNS = {
    'incident-same-pool-8-burst-80': ('same-pool', 8, 4, 80, [12, 18, 24]),
    'same-pool-8-burst-40': ('same-pool', 8, 4, 40, []),
    'bigger-pool-32-burst-80': ('same-pool', 32, 4, 80, []),
    'bigger-pool-32-burst-200': ('same-pool', 32, 4, 200, [20]),
    'separate-pools-burst-80': ('separate', 8, 4, 80, []),
    'separate-pools-burst-200': ('separate', 8, 4, 200, []),
    'async-burst-80': ('async', 8, 4, 80, []),
}
PIDS: list[int] = []


def trim(text: str) -> str:
    text = text.replace('\r\n', '\n')
    header = next((l for l in text.split('\n') if l.startswith('Full thread dump')), '')
    blocks = re.split(r'\n(?=")', text)
    kept = [b.rstrip() for b in blocks if b.startswith('"quote-worker-')]
    return '\n'.join([header, ''] + [b + '\n' for b in kept])


def run(name: str, cfg: tuple, out: Path) -> None:
    mode, workers, base, burst, dumps = cfg
    proc = subprocess.Popen(
        [str(JDK / 'bin' / 'java'), '-cp', CP, 'QuoteStarvation.java', mode, str(workers), str(base), str(burst)],
        cwd=HERE,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    PIDS.append(proc.pid)
    lines: list[str] = []
    ready = threading.Event()
    pid: list[int] = []

    def pump() -> None:
        assert proc.stdout
        for line in proc.stdout:
            if line.startswith('SLF4J'):
                continue  # slf4j-api without a provider: three "no providers" warnings
            lines.append(f'{time.strftime("%H:%M:%S")} {line.rstrip()}')
            if line.startswith('ready pid='):
                pid.append(int(line.split()[1].split('=')[1]))
                ready.set()

    reader = threading.Thread(target=pump, daemon=True)
    reader.start()
    try:
        if not ready.wait(60):
            raise RuntimeError(f'{name}: no ready line')
        t_ready = time.monotonic()
        for n, at in enumerate(dumps, start=1):
            time.sleep(max(0.0, t_ready + at - time.monotonic()))
            tool = ['jcmd', str(pid[0]), 'Thread.print', '-l'] if n == 2 else ['jstack', '-l', str(pid[0])]
            res = subprocess.run([str(JDK / 'bin' / tool[0]), *tool[1:]], capture_output=True, text=True)
            label = 'jcmd' if n == 2 else 'jstack'
            used = 'jcmd Thread.print -l' if n == 2 else 'jstack -l'
            lines.append(f'{time.strftime("%H:%M:%S")} [capture] dump {n} taken with {used}')
            raw = (res.stdout + res.stderr).replace('\r\n', '\n')
            (out / f'{name}-dump{n}-{label}-raw.txt').write_text(raw, encoding='utf-8', newline='\n')
            (out / f'{name}-dump{n}-{label}.txt').write_text(trim(raw), encoding='utf-8', newline='\n')
        proc.wait(60)
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait(10)
        reader.join(5)
        (out / f'{name}-stdout.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    version = subprocess.run([str(JDK / 'bin' / 'java'), '-version'], capture_output=True, text=True)
    (out / 'java-version.txt').write_text(version.stderr.replace('\r\n', '\n'), encoding='utf-8', newline='\n')
    for name in sys.argv[2:] or list(RUNS):
        print('run', name, flush=True)
        run(name, RUNS[name], out)
    print('started pids', PIDS, flush=True)


if __name__ == '__main__':
    main()
