-- Demo users. No identity provider: `signIn` creates a demo user from a
-- display name, and the kit starts a session for it (the kit owns the
-- `sessions` table: `@alecsibilia/ui-kit` `migrations/0001-sessions.sql`).
-- Times are ISO-8601 UTC text, like `plans.saved_at`.

CREATE TABLE users (
    user_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL
);
