-- The kit's sessions (`@alecsibilia/ui-kit/server`, `createSessions`): an
-- opaque session cookie backed by D1. The kit owns only this table; users
-- are the app's (no foreign key: the app's user lookup decides who a
-- session belongs to). Applied by `uiKitApp` and the local tooling before
-- the app's own migrations, as `0000-ui-kit-0001-sessions.sql`.
--
-- With `sessions.schema: 'app'` the app owns the table: this file is applied
-- nowhere, the app's own migrations create `sessions` with at least these
-- columns (the kit checks), and the app should test its copy against the
-- exported `@alecsibilia/ui-kit/migrations/0001-sessions.sql`.
--
-- One row per signed-in browser. `session_id` is the SHA-256 (hex) of the
-- random token in the cookie, so a leaked table can't be replayed as
-- cookies. Expiry is server-side (`expires_at`, ISO-8601 UTC); the cookie's
-- Max-Age only mirrors it. Reads never write: a session is not extended on
-- use.
CREATE TABLE sessions (
    session_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

CREATE INDEX sessions_user_id ON sessions (user_id);

-- The expired-session cleanup scans by expiry, oldest first.
CREATE INDEX sessions_expires_at ON sessions (expires_at);
