import { defineConcepts } from '@/content/define'

export default defineConcepts('redis-caching', [
  {
    id: 'concept-redis-delete-not-set',
    subtopic: 'caching-patterns',
    front: 'In cache-aside, why delete the key after a database write instead of setting the new value?',
    back: 'Two writers can commit in one order and write the cache in the other, leaving the older value cached. Deletes give the same result in either order, and the next read reloads the committed value. A TTL remains the backstop for the rarer race with a concurrent reader.',
    tags: ['cache-aside', 'invalidation'],
  },
  {
    id: 'concept-redis-miss-storms',
    subtopic: 'caching-patterns',
    front: 'Cache penetration, avalanche and stampede: what misses in each, and what is the matching fix?',
    back: '**Penetration**: keys that do not exist are never cached. Cache the negative result briefly or use a Bloom filter. **Avalanche**: many keys expire together. Add jitter to TTLs. **Stampede**: one expensive hot key expires and many callers recompute it. Allow one recomputation per key and serve the stale value meanwhile.',
    tags: ['cache-penetration', 'cache-avalanche', 'cache-stampede'],
  },
  {
    id: 'concept-redis-async-replication',
    subtopic: 'persistence-ha',
    front: 'Why can a Redis write that returned `OK` be missing after a failover?',
    back: 'Replication is asynchronous: the master replies before any replica has the write. A failover promotes a replica with whatever it had received, and the old master discards its extra data when it rejoins. `WAIT` reports how many replicas received a write, which makes loss less likely but, per the documentation, does not make Redis strongly consistent.',
    tags: ['replication', 'failover', 'data-loss'],
  },
  {
    id: 'concept-redis-safe-lock-release',
    subtopic: 'locks-limits-idempotency',
    front: 'How do you safely release a lock taken with `SET key token NX PX ttl`?',
    back: 'With a Lua script that deletes the key only if its value is still your token. The lease may have expired and another client may hold the lock, so a plain `DEL` could remove their lock, and a client-side `GET` followed by `DEL` is not atomic.',
    tags: ['distributed-lock', 'lua'],
  },
  {
    id: 'concept-redis-fencing-token',
    subtopic: 'locks-limits-idempotency',
    front: 'Why is a correctly implemented lock with a TTL not enough to protect a shared resource?',
    back: 'A holder can be paused (GC, CPU throttling, network stall) past its lease without knowing, and then write after another client has taken the lock. The fix is a fencing token: a number that increases with every grant, sent with each write and checked by the resource, which rejects anything lower than it has already accepted.',
    tags: ['fencing-token', 'lease-expiration'],
  },
])
