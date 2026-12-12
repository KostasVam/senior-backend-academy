"""Part 7B.1, GAP-NET-POOL-METRICS: the arithmetic behind question databases-ops-015.

Every input is a stated assumption of the question; nothing here is measured. Run: python pool-sizing.py
"""
import math

# Stated inputs (question databases-ops-015)
pool_per_pod = 20            # HikariCP maximumPoolSize, minimumIdle = maximumPoolSize (fixed pool)
pods_now, pods_planned, hpa_max = 6, 10, 16
max_surge = 0.25             # Kubernetes rolling update maxSurge 25 %, rounded up
max_connections = 200
superuser_reserved = 3       # superuser_reserved_connections
other_clients = {'reporting-service (2 pods x 10)': 20, 'migrations and admin': 5, 'monitoring': 3}
peak_tps, hold_ms = 3000, 12  # transactions per second at peak, mean time a connection is held
pgb_default_pool, pgb_reserve, pgb_max_client = 50, 10, 1000
nat_idle_s = 350
hikari_idle_timeout_s, hikari_max_lifetime_s = 600, 1800
tcp_retries2_timeout_s = 924.6  # Linux ip-sysctl documentation for tcp_retries2 = 15

def surge(pods: int) -> int:
    return pods + math.ceil(pods * max_surge)

others = sum(other_clients.values())
available = max_connections - superuser_reserved - others
print(f'connections left for order-service: {max_connections} - {superuser_reserved} - {others} = {available}')

for label, pods in [('now', pods_now), ('planned', pods_planned), ('HPA maximum', hpa_max)]:
    during = surge(pods)
    print(f'{label:12}: {pods:2} pods x {pool_per_pod} = {pods * pool_per_pod:3}; '
          f'during a rollout {during:2} pods x {pool_per_pod} = {during * pool_per_pod:3}; '
          f'fits in {available}: {during * pool_per_pod <= available}')

worst_pods = surge(hpa_max)
max_pool = available // worst_pods
print(f'largest per-pod pool that fits the worst case: {available} // {worst_pods} = {max_pool}')

busy = peak_tps * hold_ms / 1000
print(f"Little's law: {peak_tps} tx/s x {hold_ms} ms = {busy:.0f} connections busy on average across the fleet")
print(f'  per pod at {pods_planned} pods: {busy / pods_planned:.1f}; a pool of {max_pool} leaves x{max_pool / (busy / pods_planned):.1f} headroom')
print(f'  per pod at {hpa_max} pods: {busy / hpa_max:.2f}')

pgb_server = pgb_default_pool + pgb_reserve
db_total = pgb_server + others + superuser_reserved
clients = worst_pods * pool_per_pod
print(f'PgBouncer (transaction mode): server connections for order-service <= {pgb_default_pool} + {pgb_reserve} = {pgb_server}; '
      f'database total {pgb_server} + {others} + {superuser_reserved} = {db_total} of {max_connections}')
print(f'  client connections to PgBouncer in the worst case {worst_pods} x {pool_per_pod} = {clients} <= max_client_conn {pgb_max_client}: {clients <= pgb_max_client}')
print(f'  server pool {pgb_default_pool} vs average busy {busy:.0f}: x{pgb_default_pool / busy:.2f} headroom')

print(f'idle: NAT drops idle flows after {nat_idle_s} s; with a fixed pool idleTimeout ({hikari_idle_timeout_s} s) never retires connections, '
      f'so one can sit idle up to maxLifetime {hikari_max_lifetime_s} s = {hikari_max_lifetime_s / nat_idle_s:.1f} x the NAT timeout')
print('  on borrow, HikariCP validates connections idle > 500 ms (validationTimeout 5 s): usual symptom is borrow delays or connectionTimeout errors')
print(f'  a flow dropped mid-query can hang up to ~{tcp_retries2_timeout_s / 60:.1f} min (tcp_retries2 = 15) without a socket or query timeout')

assert available == 169 and max_pool == 8 and worst_pods == 20 and db_total == 91 and round(busy) == 36
print('assertions hold')
