CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY,
 state TEXT NOT NULL,
 session_id TEXT UNIQUE,
 lease_until INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_state_created ON orders(state, created_at);
CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rate_limits_window ON rate_limits(window);
