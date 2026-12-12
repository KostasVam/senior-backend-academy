"""Capacity and queueing check for the lesson performance-capacity-and-headroom.

Model (an assumption, not a claim about real services): each instance is an M/M/c queue,
c = 4 workers, exponential service times with mean 10 ms, Poisson arrivals (random routing
of a Poisson stream), first come first served, unbounded queue.

Part 1 computes exact M/M/c results (Erlang C). Part 2 runs a seeded discrete-event
simulation of one instance to check them, and repeats it with other service-time
variability (deterministic, and a hyperexponential with coefficient of variation 2) at the
same mean, to show the effect of variability. Part 3 checks the numbers used in the
questions sysdesign-estimation-014 and -015.

Run: python capacity_queueing.py   (Python 3.11, standard library only)
"""
import heapq
import math
import random

C = 4  # workers per instance
S = 0.010  # mean service time, seconds
MU = 1 / S  # service rate per worker
PEAK = 2400.0  # requests per second, whole fleet


def erlang_c(c, a):
    """Probability that an arrival waits in M/M/c, a = lambda/mu offered load."""
    rho = a / c
    s = sum(a**k / math.factorial(k) for k in range(c))
    top = a**c / math.factorial(c) / (1 - rho)
    return top / (s + top)


def mmc(lam, c=C, mu=MU):
    a = lam / mu
    rho = a / c
    if rho >= 1:
        return dict(rho=rho, stable=False)
    pw = erlang_c(c, a)
    theta = c * mu - lam  # rate of the exponential wait, given that a request waits
    wq = pw / theta
    t_mean = wq + 1 / mu

    def tail(t):  # P(response time > t): wait (0 or Exp(theta)) plus Exp(mu) service
        if abs(theta - mu) < 1e-12:
            conv = math.exp(-mu * t) * (1 + mu * t)
        else:
            conv = (mu * math.exp(-theta * t) - theta * math.exp(-mu * t)) / (mu - theta)
        return (1 - pw) * math.exp(-mu * t) + pw * conv

    def quantile(p):
        lo, hi = 0.0, 10.0
        for _ in range(200):
            mid = (lo + hi) / 2
            if tail(mid) > 1 - p:
                lo = mid
            else:
                hi = mid
        return (lo + hi) / 2

    return dict(rho=rho, stable=True, pw=pw, wq=wq, t_mean=t_mean, p99=quantile(0.99), L=lam * t_mean)


def simulate(lam, service, n=2_000_000, seed=7, c=C):
    """FCFS multi-server queue; returns mean and p99 response time of the second half."""
    rng = random.Random(seed)
    free = [0.0] * c  # time each worker becomes free
    heapq.heapify(free)
    t = 0.0
    resp = []
    for i in range(n):
        t += rng.expovariate(lam)
        start = max(t, heapq.heappop(free))
        end = start + service(rng)
        heapq.heappush(free, end)
        if i >= n // 2:
            resp.append(end - t)
    resp.sort()
    return sum(resp) / len(resp), resp[int(0.99 * len(resp))]


def exp_service(rng):
    return rng.expovariate(MU)


def det_service(rng):
    return S


def h2_service(rng, cv2=4.0):
    # Balanced-means two-phase hyperexponential with mean S and squared CV cv2.
    p = 0.5 * (1 + math.sqrt((cv2 - 1) / (cv2 + 1)))
    m1, m2 = S / (2 * p), S / (2 * (1 - p))
    return rng.expovariate(1 / m1) if rng.random() < p else rng.expovariate(1 / m2)


def ms(x):
    return f"{x * 1000:.1f} ms"


print("Part 1: exact M/M/4 per instance, mean service 10 ms, peak 2,400 req/s")
for n in (10, 9, 8, 7, 6):
    lam = PEAK / n
    r = mmc(lam)
    if not r["stable"]:
        print(f"  {n:2d} instances: {lam:6.1f} req/s each, utilisation {r['rho']:.3f}: unstable (queue grows without bound)")
        continue
    print(
        f"  {n:2d} instances: {lam:6.1f} req/s each, utilisation {r['rho']:.3f}, P(wait) {r['pw']:.3f}, "
        f"mean {ms(r['t_mean'])}, p99 {ms(r['p99'])}, in system L {r['L']:.2f}"
    )

print("\nPart 2: seeded simulation of one instance (2,000,000 requests, seed 7, second half measured)")
for n in (10, 7):
    lam = PEAK / n
    for name, svc in (("exponential (CV 1)", exp_service), ("deterministic (CV 0)", det_service), ("hyperexponential (CV 2)", h2_service)):
        m, p = simulate(lam, svc)
        print(f"  {n:2d} instances, {name:24s}: mean {ms(m)}, p99 {ms(p)}")
    wq = mmc(lam)["wq"]
    for cv2 in (0.0, 4.0):  # Allen-Cunneen approximation: Wq(M/G/c) ~ Wq(M/M/c) * (1 + Cs^2) / 2
        print(f"  {n:2d} instances, approx. mean for Cs^2={cv2:g}: {ms(wq * (1 + cv2) / 2 + S)}")

print("\nPart 3: question arithmetic")
# sysdesign-estimation-014: cost per million requests
inst, rate, avg_rps, peak_rps = 24, 0.30, 1000, 3000
per_hour = inst * rate
print(f"  014 fleet cost per hour {per_hour:.2f}; requests per hour {avg_rps * 3600:,}; cost per million {per_hour / (avg_rps * 3600 / 1e6):.4f}")
print(f"  014 trap (peak rate used): {per_hour / (peak_rps * 3600 / 1e6):.4f} per million")
month_h = 730
print(f"  014 follow-up monthly fleet cost {per_hour * month_h:.0f}; requests per month {avg_rps * 3600 * month_h / 1e9:.3f} billion")

# sysdesign-estimation-015: growth, scale out versus optimise versus N+1
peak_now, growth, tested, target, zones = 5400, 1.4, 300, 0.75, 3
peak_next = peak_now * growth


def zone_fleet(per_inst_capacity):
    usable = per_inst_capacity * target
    survivors = math.ceil(peak_next / usable - 1e-9)
    per_zone = math.ceil(survivors / (zones - 1))
    return usable, survivors, per_zone * zones


print(f"  015 next-year peak {peak_next:.0f} req/s")
u, s_, total = zone_fleet(tested)
print(f"  015 scale out: usable {u:.1f}/inst, survivors needed {s_} ({peak_next / u:.2f}), fleet {total}")
cap_opt = tested / 0.7
u2, s2, total2 = zone_fleet(cap_opt)
print(f"  015 optimise 30% CPU: capacity {cap_opt:.1f}, usable {u2:.1f}, survivors {s2} ({peak_next / u2:.2f}), fleet {total2}")
inst_month = 0.40 * month_h
saved = (total - total2) * inst_month
print(f"  015 instance-month {inst_month:.0f}; avoided {total - total2} instances = {saved:.0f}/month; break-even 40,000 / {saved:.0f} = {40000 / saved:.1f} months")
n1 = math.ceil(peak_next / u - 1e-9) + 1
print(f"  015 N+1 fleet {n1}; zone sizes 12,12,11; after losing a 12-instance zone {n1 - 12} left: {peak_next / (n1 - 12):.1f} req/s each vs tested {tested}")
print(f"  015 cost difference scale-out vs N+1: {(total - n1) * inst_month:.0f}/month")
print(f"  015 normal-operation utilisation: scale-out {peak_next / (total * tested):.3f}, N+1 {peak_next / (n1 * tested):.3f}")
cap15 = tested / 0.85
u3, s3, total3 = zone_fleet(cap15)
saved15 = (total - total3) * inst_month
print(f"  015 if only 15% CPU saved: capacity {cap15:.1f}, usable {u3:.1f}, survivors {s3} ({peak_next / u3:.2f}), fleet {total3}; avoided {total - total3} = {saved15:.0f}/month; break-even {40000 / saved15:.1f} months")
today_cap = 36 * 2 // 3 * tested * target
print(f"  015 today's 36 instances carry {today_cap:.0f} req/s within the zone rule")
# sysdesign-estimation-014 follow-ups
w = 0.15 * 3 / (0.15 * 3 + 0.85 * 1)
print(f"  014 tenant share with 15% of requests at 3x cost: {w:.4f}")
print(f"  014 night scale-down average 18 instances: {18 * 0.30 / 3.6:.2f} per million")

# Part 4: sysdesign-estimation-016, a request mix on 8 workers at 50% and 80% utilisation
print("\nPart 4: request mix (95% at 5 ms, 5% at 200 ms) on 8 workers, Poisson arrivals")
P_SLOW, S_FAST, S_SLOW, W = 0.05, 0.005, 0.200, 8
mean_s = (1 - P_SLOW) * S_FAST + P_SLOW * S_SLOW
ex2 = (1 - P_SLOW) * S_FAST**2 + P_SLOW * S_SLOW**2
cv2 = (ex2 - mean_s**2) / mean_s**2
print(f"  mean service {ms(mean_s)}, CV {math.sqrt(cv2):.2f}, CV^2 {cv2:.2f}, Kingman/Allen-Cunneen factor (1+CV^2)/2 = {(1 + cv2) / 2:.2f}")
print(f"  M/M/1 shape: S/(1-rho) at 50% = {1 / 0.5:.1f} S, at 80% = {1 / 0.2:.1f} S; rho/(1-rho) {0.5 / 0.5:.1f} -> {0.8 / 0.2:.1f}")
print(f"  fleet at 80% target vs 50%: {0.5 / 0.8:.3f} of the instances ({1 - 0.5 / 0.8:.1%} fewer)")


def mix_service(rng):
    return S_SLOW if rng.random() < P_SLOW else S_FAST


def exp_mean_service(rng):
    return rng.expovariate(1 / mean_s)


for rho in (0.5, 0.8):
    lam = rho * W / mean_s
    r = mmc(lam, c=W, mu=1 / mean_s)
    print(f"  rho {rho:.1f}: {lam:.0f} req/s; M/M/8 exact mean wait {ms(r['wq'])}, p99 response {ms(r['p99'])}; Allen-Cunneen mean wait {ms(r['wq'] * (1 + cv2) / 2)}")
    for name, svc in (("exponential, same mean", exp_mean_service), ("95/5 mix", mix_service)):
        rng_seeded = simulate(lam, svc, c=W)
        print(f"    simulated {name:24s}: mean response {ms(rng_seeded[0])}, p99 {ms(rng_seeded[1])}")

def simulate_mix(lam, n=2_000_000, seed=7, c=W):
    """Same FCFS queue with the 95/5 mix; reports the mean wait and the p99 of the fast lookups only."""
    rng = random.Random(seed)
    free = [0.0] * c
    t = 0.0
    waits, fast = [], []
    for i in range(n):
        t += rng.expovariate(lam)
        start = max(t, heapq.heappop(free))
        slow = rng.random() < P_SLOW
        end = start + (S_SLOW if slow else S_FAST)
        heapq.heappush(free, end)
        if i >= n // 2:
            waits.append(start - t)
            if not slow:
                fast.append(end - t)
    fast.sort()
    return sum(waits) / len(waits), fast[int(0.99 * len(fast))]


for rho in (0.5, 0.8):
    lam = rho * W / mean_s
    wq, p99_fast = simulate_mix(lam)
    print(f"  rho {rho:.1f}: 95/5 mix simulated mean wait {ms(wq)}, p99 of the 5 ms lookups {ms(p99_fast)}")

# Sensitivity of the CV to the per-kind distribution (re-review N1): exponential within each kind
ex2_exp = (1 - P_SLOW) * 2 * S_FAST**2 + P_SLOW * 2 * S_SLOW**2
cv2_exp = (ex2_exp - mean_s**2) / mean_s**2
print(f"  if each kind were exponential: CV {math.sqrt(cv2_exp):.2f}, CV^2 {cv2_exp:.2f}, factor {(1 + cv2_exp) / 2:.2f} (the item states constant times per kind)")
