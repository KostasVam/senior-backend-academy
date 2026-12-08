-- Token bucket, one atomic step. Redis runs a script without interleaving any other command,
-- so everything this script reads and writes happens as one step for every other client.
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
-- TODO (stage bucket): read the state, take the permits if there are enough, write the state.
-- TODO (stage refill): add the tokens earned since the last update, exactly, with whole numbers.
-- TODO (stage expiry): let the state expire when the bucket would be full again.

return redis.error_reply('token_bucket.lua is not written yet')
