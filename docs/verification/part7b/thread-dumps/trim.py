"""Part 7B: trim the raw dumps written by capture.py to the application threads.

Keeps the dump's header line, every thread block whose name starts with one of the program's
thread-name prefixes (frames, states, lock ids and "Locked ownable synchronizers" unchanged),
and the "Found one Java-level deadlock" section if there is one. JVM-internal threads (GC,
compiler, reference handler and so on) and the SMR address list are dropped. Nothing inside a
kept block is edited.

    python trim.py <raw-dir> <out-dir>
"""
import re
import sys
from pathlib import Path

PREFIXES = {
    'deadlock': ['transfer-worker', 'audit-worker'],
    'starvation': ['batch-exporter', 'report-reader-'],
    'blocking-io': ['inventory-client-', 'silent-partner'],
    'contention': ['pricing-'],
    'saturation': ['export-worker-', 'export-intake'],
    'queued-work': ['report-worker-', 'request-'],
    'same-pool-wait': ['order-worker-'],
    'pool-exhaustion': ['order-sync-', 'checkout-', 'orders-pool'],
}


def trim(text: str, prefixes: list[str]) -> str:
    text = text.replace('\r\n', '\n')
    header = next((l for l in text.split('\n') if l.startswith('Full thread dump')), '')
    i = text.find('Found one Java-level deadlock')
    threads = text if i < 0 else text[:i]
    blocks = re.split(r'\n(?=")', threads)
    kept = [b.rstrip() for b in blocks if any(b.startswith(f'"{p}') for p in prefixes)]
    out = [header, ''] + [b + '\n' for b in kept]
    if i >= 0:
        out.append(text[i:].rstrip() + '\n')
    return '\n'.join(out)


def main() -> None:
    raw, dest = Path(sys.argv[1]), Path(sys.argv[2])
    dest.mkdir(parents=True, exist_ok=True)
    for name, prefixes in PREFIXES.items():
        for f in sorted(raw.glob(f'{name}-[12]-*.txt')):
            (dest / f.name).write_text(trim(f.read_text(encoding='utf-8'), prefixes), encoding='utf-8', newline='\n')
        out = raw / f'{name}-stdout.txt'
        if out.exists():
            (dest / out.name).write_text(out.read_text(encoding='utf-8'), encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
