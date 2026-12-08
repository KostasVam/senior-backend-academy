DROP TABLE IF EXISTS orders, outbox, broker, consumer_effects, processed_events;
CREATE TABLE orders (id text PRIMARY KEY, total int CHECK (total > 0));
CREATE TABLE outbox (seq bigserial PRIMARY KEY, event text UNIQUE, order_id text, published boolean DEFAULT false);
CREATE TABLE broker (offs bigserial PRIMARY KEY, event text, relay text);   -- "broker" = append-only table
CREATE TABLE consumer_effects (order_id text, event text);
CREATE TABLE processed_events (event text PRIMARY KEY);
