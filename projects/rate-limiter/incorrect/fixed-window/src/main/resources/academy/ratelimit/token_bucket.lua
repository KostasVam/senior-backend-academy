-- Token bucket, one atomic step. Redis runs a script without interleaving any other command,
-- so the read, the refill, the take and the write below cannot race with another instance.
--
-- KEYS[1]  the bucket of one client
-- ARGV[1]  capacity (tokens)
-- ARGV[2]  refill tokens per period
-- ARGV[3]  refill period (milliseconds)
-- ARGV[4]  permits requested
-- ARGV[5]  now (milliseconds since the epoch), or -1 to read the Redis server's clock
--
-- Returns {allowed (1 or 0), whole tokens remaining, retry after (milliseconds, 0 if allowed)}.
--
-- Arithmetic in whole "units": one token is `period` units and every millisecond adds `rate`
-- units. Nothing is rounded, so a refill of 1 token every 3 ms reaches exactly 1 token after
-- 3 ms, and partial progress is kept between calls. (With fractional tokens in doubles, 0.1 + 0.2
-- is not 0.3, and boundaries drift by a millisecond.) The policy limits keep units below 2^53.

local capacity = tonumber(ARGV[1])
local rate = tonumber(ARGV[2])
local period = tonumber(ARGV[3])
local requested = tonumber(ARGV[4])
local now = tonumber(ARGV[5])

if now < 0 then
  local t = redis.call('TIME') -- seconds and microseconds
  now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
end

-- MISTAKE: a fixed window, not a token bucket. Up to `capacity` requests per window of
-- `period` ms, counted from the start of each window; nothing comes back within a window.
local window = math.floor(now / period)
local counter = KEYS[1] .. ':' .. window
local used = tonumber(redis.call('GET', counter) or '0')
if used + requested <= capacity then
  redis.call('INCRBY', counter, requested)
  redis.call('PEXPIRE', counter, period)
  return {1, capacity - used - requested, 0}
end
do return {0, capacity - used, (window + 1) * period - now} end
-- (The token bucket below is never reached; it is left as in the reference.)

local full = capacity * period
local state = redis.call('HMGET', KEYS[1], 'units', 'ts')
local units = tonumber(state[1])
local ts = tonumber(state[2])

if units == nil or ts == nil then
  -- No state: a new client, or a bucket that expired because it was full again.
  units = full
  ts = now
elseif now > ts then
  -- Refill for the time since the last update, but no further than full: the cap on elapsed
  -- time also keeps elapsed * rate small.
  local elapsed = math.min(now - ts, math.ceil((full - units) / rate))
  units = math.min(full, units + elapsed * rate)
  ts = now
end
-- If now <= ts, the caller's clock is at or behind the last update (another instance's clock is
-- ahead, or this one went back). Nothing is refilled and ts stays: time never runs backwards for
-- a bucket, so a lagging clock cannot count the same interval twice. (The retry time below is
-- then measured from ts, so such a caller is told slightly too little.)

local need = requested * period
local allowed = 0
local retry = 0
if units >= need then
  units = units - need
  allowed = 1
else
  retry = math.ceil((need - units) / rate)
end

redis.call('HSET', KEYS[1], 'units', units, 'ts', ts)
-- Expire the bucket when it would be full again: from then on, no state and a full bucket mean
-- the same thing, so idle clients cost no memory. The TTL runs on Redis's clock, so this holds
-- when the callers' clocks agree with it (always, with the server clock). The DEL branch is
-- defensive: with at least one permit requested, the bucket is never full after a decision.
local ttl = math.ceil((full - units) / rate)
if ttl > 0 then
  redis.call('PEXPIRE', KEYS[1], ttl)
else
  redis.call('DEL', KEYS[1])
end

return {allowed, math.floor(units / period), retry}
