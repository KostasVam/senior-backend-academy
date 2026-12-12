#!/usr/bin/env python3
"""Deterministic reproduction for incident-lease-expiry-stale-writer (Part 7B, P7B.4).

A stock reconciler runs on two instances, rec-a and rec-b. One of them holds a lease in a
coordination store and applies stock adjustments (deltas) to an inventory store in batches.
Before each batch the leader checks that it still holds the lease. That check runs in the
leader's own process, so a stop-the-world pause between the check and the write is invisible
to it.

Time is a virtual clock. Nothing sleeps and nothing depends on the host: every event is an
entry in a priority queue ordered by (virtual time, sequence number), so the interleaving is
the same on every run. A process pause is modelled exactly as a stop-the-world pause behaves:
every event of the paused process that falls inside the pause is deferred to the moment the
pause ends, in its original order. Events of other processes, and the lease expiry in the
coordination store, are not affected.

Timeline constants are the ones the incident uses (seconds after 10:15:00 UTC):
  lease TTL 6 s, renewal every 2 s (phase .880), rec-b polls for the lease every 1 s (phase .400)
  rec-a: batch 1 check at 32.600, one batch every 1.25 s; a batch is checked, computed for
         0.114 s, sent at check + 0.300 and applied by the store 0.180 s after it is sent
  GC pause of rec-a from 40.214 to 52.731 (12.517 s), right after the batch 7 deltas are computed;
  events strictly inside the pause are deferred to its end
  rec-a holds lease epoch 417; the next grant is epoch 418
The batches are smaller than in the incident (3 SKUs instead of 500) and there are 9, not 37.

Scenarios
  A  no fencing: the store applies every write it receives (the incident)
  B  fencing: the store rejects a write whose epoch is lower than the highest it has accepted
  C  "restart the job and let the next run fix it", on the state A leaves
  D  C with fencing and idempotent adjustments (unique key per movement file and SKU)

Run: python lease_expiry_repro.py   (Python 3.10+, no dependencies)
"""
import heapq
import itertools
import platform

TTL = 6.000
RENEW_EVERY = 2.000
RENEW_PHASE = 35.880
POLL_EVERY = 1.000
POLL_PHASE = 41.400
RUN_START = 32.600
BATCH_PERIOD = 1.250
COMPUTE = 0.114
SEND_AFTER = 0.300
APPLY_LATENCY = 0.180
PAUSE = (40.214, 52.731)
FIRST_EPOCH = 417
BATCHES = 9
PAUSED_BATCH = 7
TAKEOVER_SETUP = 0.300  # rec-b reads the progress table before its first batch


def clock(t):
    """Seconds after 10:15:00 as a wall-clock string."""
    ms = round(t * 1000)
    m, rem = divmod(ms, 60_000)
    s, ms = divmod(rem, 1000)
    return f'10:{15 + m:02d}:{s:02d}.{ms:03d}'


# Movement deltas per batch: (sku, delta). Deterministic, invented for the reproduction.
def movements(file_id, batches):
    out = {}
    for b in range(1, batches + 1):
        out[b] = []
        for i in range(3):
            n = (b * 7 + i * 5) % 11
            delta = n - 4 if n != 4 else 3
            out[b].append((f'SKU-{file_id}-{b:02d}{i}', delta))
    return out


class Coord:
    """The coordination store: one lease, an epoch that grows on every grant."""

    def __init__(self, holder, epoch, expires):
        self.holder, self.epoch, self.expires = holder, epoch, expires

    def acquire(self, who, now):
        if self.holder is not None and now < self.expires:
            return None
        self.epoch += 1
        self.holder, self.expires = who, now + TTL
        return self.epoch

    def renew(self, who, epoch, now):
        if self.holder == who and self.epoch == epoch and now < self.expires:
            self.expires = now + TTL
            return True
        return False

    def current(self, now):
        return (self.holder, self.epoch) if now < self.expires else (None, self.epoch)


class Store:
    """The inventory store. `fenced` turns on the epoch check; `idempotent` the unique key."""

    def __init__(self, fenced=False, idempotent=False):
        self.fenced, self.idempotent = fenced, idempotent
        self.max_epoch = 0
        self.stock = {}
        self.audit = []  # (applied_at, movement_file, batch, sku, delta, owner, epoch)
        self.progress = {}  # (movement_file, batch) -> (owner, epoch)
        self.keys = set()

    def apply(self, now, file_id, batch, deltas, owner, epoch, log):
        if self.fenced and epoch < self.max_epoch:
            log(now, 'store', f'REJECT batch {batch} from {owner}: epoch {epoch} < highest accepted {self.max_epoch}')
            return False
        if self.fenced:
            self.max_epoch = epoch
        applied = 0
        for sku, d in deltas:
            if self.idempotent:
                if (file_id, sku) in self.keys:
                    continue
                self.keys.add((file_id, sku))
            self.stock[sku] = self.stock.get(sku, 0) + d
            self.audit.append((now, file_id, batch, sku, d, owner, epoch))
            applied += 1
        log(now, 'store', f'applied batch {batch} from {owner} (epoch {epoch}): {applied} of {len(deltas)} rows')
        return True

    def mark_done(self, now, file_id, batch, owner, epoch):
        self.progress[(file_id, batch)] = (owner, epoch)


class Sim:
    def __init__(self, coord, store, pauses=None):
        self.q, self.seq = [], itertools.count()
        self.coord, self.store = coord, store
        self.pauses = pauses or {}  # process -> (start, end)
        self.lines = []
        self.stopped = set()

    def log(self, t, who, msg):
        self.lines.append(f'{clock(t)}  {who:<6} {msg}')

    def at(self, t, proc, fn):
        heapq.heappush(self.q, (t, next(self.seq), proc, fn))

    def run(self, until):
        while self.q:
            t, s, proc, fn = heapq.heappop(self.q)
            if t > until:
                break
            if proc in self.stopped:
                continue
            p = self.pauses.get(proc)
            if p and p[0] < t < p[1]:
                heapq.heappush(self.q, (p[1], s, proc, fn))  # deferred, keeps its order
                continue
            fn(t)


class Reconciler:
    def __init__(self, sim, name, file_id, plan, epoch=None):
        self.sim, self.name, self.file_id, self.plan = sim, name, file_id, plan
        self.epoch = epoch

    def start_renewals(self, first):
        def renew(t):
            if self.epoch is None:
                return
            if self.sim.coord.renew(self.name, self.epoch, t):
                self.sim.log(t, self.name, f'lease renewed (epoch {self.epoch}), expires {clock(t + TTL)}')
                self.sim.at(t + RENEW_EVERY, self.name, renew)
            else:
                self.sim.log(t, self.name, f'lease renewal FAILED (epoch {self.epoch} no longer current)')

        self.sim.at(first, self.name, renew)

    def poll(self, first):
        def try_acquire(t):
            if self.epoch is not None:
                return
            e = self.sim.coord.acquire(self.name, t)
            if e is None:
                self.sim.at(t + POLL_EVERY, self.name, try_acquire)
                return
            self.epoch = e
            self.sim.log(t, self.name, f'lease ACQUIRED, epoch {e}, expires {clock(t + TTL)}')
            self.start_renewals(t + RENEW_EVERY)
            done = [b for (f, b) in self.sim.store.progress if f == self.file_id]
            nxt = max(done, default=0) + 1
            self.sim.log(t, self.name, f'progress table: batches 1-{nxt - 1} done, resuming at batch {nxt}')
            self.batch(nxt, t + TAKEOVER_SETUP)

        self.sim.at(first, self.name, try_acquire)

    def batch(self, b, t0):
        if b > len(self.plan):
            self.sim.at(t0, self.name, lambda t: self.sim.log(t, self.name, f'run complete ({len(self.plan)} batches)'))
            return

        def check(t):
            holder, epoch = self.sim.coord.current(t)
            if holder != self.name or epoch != self.epoch:
                self.sim.log(t, self.name, f'lease check before batch {b}: holder {holder} epoch {epoch}; stopping run')
                self.sim.stopped.add(self.name)
                return
            self.sim.log(t, self.name, f'lease check before batch {b}: holder {holder} epoch {epoch} OK')
            self.sim.at(t + COMPUTE, self.name, lambda t2: self.sim.log(t2, self.name, f'batch {b}: deltas computed'))
            self.sim.at(t + SEND_AFTER, self.name, send)

        def send(t):
            self.sim.log(t, self.name, f'batch {b}: sending {len(self.plan[b])} adjustments (epoch {self.epoch})')

            def land(t2):
                ok = self.sim.store.apply(t2, self.file_id, b, self.plan[b], self.name, self.epoch, self.sim.log)
                if not ok:
                    self.sim.log(t2, self.name, 'write rejected: lease lost, stopping run without retry')
                    self.sim.stopped.add(self.name)
                    return
                self.sim.store.mark_done(t2, self.file_id, b, self.name, self.epoch)
                self.batch(b + 1, t2 + BATCH_PERIOD - SEND_AFTER - APPLY_LATENCY)

            self.sim.at(t + APPLY_LATENCY, 'db', land)

        self.sim.at(t0, self.name, check)


def incident_run(fenced, idempotent=False):
    plan = movements('F1015', BATCHES)
    coord = Coord('rec-a', FIRST_EPOCH, RENEW_PHASE - RENEW_EVERY + TTL)
    store = Store(fenced=fenced, idempotent=idempotent)
    for b in plan:
        for sku, _ in plan[b]:
            store.stock[sku] = 20
    if fenced:
        store.max_epoch = FIRST_EPOCH
    sim = Sim(coord, store, pauses={'rec-a': PAUSE})
    a = Reconciler(sim, 'rec-a', 'F1015', plan, epoch=FIRST_EPOCH)
    b = Reconciler(sim, 'rec-b', 'F1015', plan)
    a.start_renewals(RENEW_PHASE)
    a.batch(1, RUN_START)
    b.poll(POLL_PHASE)
    sim.run(until=55.0)
    return sim, plan


def expected_stock(plan):
    return {sku: 20 + d for b in plan for sku, d in plan[b]}


def summarize(sim, plan, title):
    print(f'## {title}')
    print(f'GC pause of rec-a: {clock(PAUSE[0])} to {clock(PAUSE[1])} ({PAUSE[1] - PAUSE[0]:.3f} s); '
          f'lease TTL {TTL:.0f} s, so the pause is {(PAUSE[1] - PAUSE[0]) / TTL:.2f} x the TTL')
    for line in sim.lines:
        print(line)
    exp = expected_stock(plan)
    wrong = {k: (v, exp[k]) for k, v in sim.store.stock.items() if v != exp[k]}
    print(f'SKUs with a wrong count: {len(wrong)} of {len(exp)}')
    for sku, (got, want) in sorted(wrong.items()):
        print(f'  {sku}: store {got}, correct {want}, off by {got - want:+d}')
    print()
    return wrong


def forensic(store):
    """Writes for a batch whose epoch is lower than an epoch already applied to that batch."""
    rows = []
    by_batch = {}
    for (t, f, b, sku, d, owner, e) in sorted(store.audit):
        seen = by_batch.setdefault((f, b), [])
        if seen and e < max(seen):
            rows.append((clock(t), f, b, sku, d, owner, e, max(seen)))
        seen.append(e)
    return rows


def main():
    print(f'Python {platform.python_version()}. Deterministic reproduction on a virtual clock; times are 10:15:00 + virtual seconds.')
    print()
    sim_a, plan = incident_run(fenced=False)
    wrong_a = summarize(sim_a, plan, 'A. No fencing: the store applies every write it receives')
    print('Forensic query on the adjustment audit (stale epoch written after a newer epoch, same batch):')
    for r in forensic(sim_a.store):
        print(f'  applied {r[0]}  file {r[1]} batch {r[2]} {r[3]} delta {r[4]:+d} by {r[5]} epoch {r[6]} '
              f'(epoch {r[7]} had already applied this batch)')
    print()

    sim_b, _ = incident_run(fenced=True)
    wrong_b = summarize(sim_b, plan, 'B. Fencing: the store rejects an epoch lower than the highest it has accepted')

    # C. Restart and let the next run fix it, starting from the state scenario A left.
    print('## C. "Restart the job and let the next run fix it", from the state A left')
    store = sim_a.store
    plan2 = movements('F1030', 2)
    for b in plan2:
        for sku, _ in plan2[b]:
            store.stock[sku] = 20
    coord = Coord(None, sim_a.coord.epoch, 0.0)
    sim_c = Sim(coord, store)
    # Both instances are restarted at 10:30:00 (900 s). The new leader runs the 10:30 file. Its
    # batch 1 is applied, then the instances are restarted again before the progress row is
    # written (the progress row is a separate statement, 0.050 s after the batch).
    t0 = 900.0
    e = coord.acquire('rec-a', t0)
    sim_c.log(t0, 'rec-a', f'restarted; lease ACQUIRED, epoch {e}; processes the movement file F1030')
    store.apply(t0 + 0.480, 'F1030', 1, plan2[1], 'rec-a', e, sim_c.log)
    sim_c.log(t0 + 0.500, 'ops', 'instances restarted again before the progress row for batch 1 was written')
    e2 = coord.acquire('rec-b', t0 + 0.500 + TTL)
    sim_c.log(t0 + 0.500 + TTL, 'rec-b', f'lease ACQUIRED, epoch {e2}; progress table has no batch of F1030 done')
    for b in plan2:
        ok = store.apply(t0 + 7.0 + b, 'F1030', b, plan2[b], 'rec-b', e2, sim_c.log)
        if ok:
            store.mark_done(t0 + 7.05 + b, 'F1030', b, 'rec-b', e2)
    for line in sim_c.lines:
        print(line)
    exp = {**expected_stock(plan), **expected_stock(plan2)}
    wrong_c = {k: (v, exp[k]) for k, v in store.stock.items() if v != exp[k]}
    print(f'SKUs with a wrong count after the restart: {len(wrong_c)} of {len(exp)} '
          f'(the {len(wrong_a)} from the 10:15 file are still wrong; the next run reads only the new file)')
    for sku, (got, want) in sorted(wrong_c.items()):
        print(f'  {sku}: store {got}, correct {want}, off by {got - want:+d}')
    print()

    # D. The same restart with fencing and idempotent adjustments.
    print('## D. The same restart with fencing and an idempotency key (movement file, SKU)')
    store_d = Store(fenced=True, idempotent=True)
    for b in plan2:
        for sku, _ in plan2[b]:
            store_d.stock[sku] = 20
    store_d.max_epoch = sim_a.coord.epoch
    coord_d = Coord(None, sim_a.coord.epoch, 0.0)
    sim_d = Sim(coord_d, store_d)
    e = coord_d.acquire('rec-a', t0)
    sim_d.log(t0, 'rec-a', f'restarted; lease ACQUIRED, epoch {e}; processes the movement file F1030')
    store_d.apply(t0 + 0.480, 'F1030', 1, plan2[1], 'rec-a', e, sim_d.log)
    sim_d.log(t0 + 0.500, 'ops', 'instances restarted again before the progress row for batch 1 was written')
    e2 = coord_d.acquire('rec-b', t0 + 0.500 + TTL)
    sim_d.log(t0 + 0.500 + TTL, 'rec-b', f'lease ACQUIRED, epoch {e2}; progress table has no batch of F1030 done')
    for b in plan2:
        if store_d.apply(t0 + 7.0 + b, 'F1030', b, plan2[b], 'rec-b', e2, sim_d.log):
            store_d.mark_done(t0 + 7.05 + b, 'F1030', b, 'rec-b', e2)
    # The paused writer of scenario A, replayed against this store with its old epoch.
    store_d.apply(t0 + 10.0, 'F1030', 1, plan2[1], 'rec-a', e, sim_d.log)
    for line in sim_d.lines:
        print(line)
    exp2 = expected_stock(plan2)
    wrong_d = {k: v for k, v in store_d.stock.items() if v != exp2[k]}
    print(f'SKUs with a wrong count: {len(wrong_d)} of {len(exp2)}')
    print()

    print('## Summary')
    print(f'A no fencing:            {len(wrong_a)} SKUs wrong (every SKU of batch {PAUSED_BATCH}, each off by its own delta)')
    print(f'B fencing:               {len(wrong_b)} SKUs wrong; the paused writer is rejected and stops')
    print(f'C restart, next run:     {len(wrong_c)} SKUs wrong (A not repaired, plus the replayed batch)')
    print(f'D fencing + idempotency: {len(wrong_d)} SKUs wrong')
    assert len(wrong_a) == 3 and len(wrong_b) == 0 and len(wrong_d) == 0 and len(wrong_c) == 6


if __name__ == '__main__':
    main()
