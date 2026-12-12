"""Part 7B: run each thread-dump program on JDK 21 and capture two successive dumps.

For every program: start it, wait for its "ready pid=N" line, wait 3 s, take a first dump with
`jstack -l <pid>`, wait 4 s, take a second dump with `jcmd <pid> Thread.print -l`, then stop the
process (each program also exits by itself after 40 s). Raw dumps and the program's own output
go to the directory given as the first argument.

    python capture.py <raw-output-dir>

JDK_HOME defaults to the Temurin 21 install used for the records in thread-dumps.md.
"""
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
JDK = Path(os.environ.get('JDK_HOME', r'C:\Program Files\Eclipse Adoptium\jdk-21.0.5.11-hotspot'))
M2 = Path(os.environ.get('M2_REPO', r'E:\dev\.m2\repository'))
HIKARI_CP = os.pathsep.join(
    str(M2 / p)
    for p in (
        'com/zaxxer/HikariCP/7.1.0/HikariCP-7.1.0.jar',
        'com/h2database/h2/2.5.252/h2-2.5.252.jar',
        'org/slf4j/slf4j-api/2.0.17/slf4j-api-2.0.17.jar',
    )
)
PROGRAMS = {
    'deadlock': ['Deadlock.java'],
    'starvation': ['Starvation.java'],
    'blocking-io': ['BlockingIo.java'],
    'contention': ['Contention.java'],
    'saturation': ['Saturation.java'],
    'queued-work': ['QueuedWork.java'],
    'same-pool-wait': ['SamePoolWait.java'],
    'pool-exhaustion': ['-cp', HIKARI_CP, 'PoolExhaustion.java'],
}


def run(name: str, args: list[str], out: Path) -> None:
    proc = subprocess.Popen(
        [str(JDK / 'bin' / 'java'), *args],
        cwd=HERE,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    lines: list[str] = []
    ready = threading.Event()
    pid: list[int] = []

    def pump() -> None:
        assert proc.stdout
        for line in proc.stdout:
            lines.append(f'{time.strftime("%H:%M:%S")} {line.rstrip()}')
            if line.startswith('ready pid='):
                pid.append(int(line.split('=')[1]))
                ready.set()

    threading.Thread(target=pump, daemon=True).start()
    try:
        if not ready.wait(60):
            raise RuntimeError(f'{name}: no ready line')
        time.sleep(3)
        first = subprocess.run([str(JDK / 'bin' / 'jstack'), '-l', str(pid[0])], capture_output=True, text=True)
        lines.append(f'{time.strftime("%H:%M:%S")} [capture] dump 1 taken with jstack -l')
        time.sleep(4)
        second = subprocess.run(
            [str(JDK / 'bin' / 'jcmd'), str(pid[0]), 'Thread.print', '-l'], capture_output=True, text=True
        )
        lines.append(f'{time.strftime("%H:%M:%S")} [capture] dump 2 taken with jcmd Thread.print -l')
        (out / f'{name}-1-jstack.txt').write_text(first.stdout + first.stderr, encoding='utf-8')
        (out / f'{name}-2-jcmd.txt').write_text(second.stdout + second.stderr, encoding='utf-8')
        time.sleep(2)
    finally:
        proc.kill()
        proc.wait(10)
        time.sleep(0.5)
        (out / f'{name}-stdout.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    selected = sys.argv[2:] or list(PROGRAMS)
    for name in selected:
        print('capturing', name, flush=True)
        run(name, PROGRAMS[name], out)


if __name__ == '__main__':
    main()
