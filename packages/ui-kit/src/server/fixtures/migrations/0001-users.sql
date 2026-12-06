-- A fixture app's users table, applied after the kit's own sessions table.
CREATE TABLE users (
    user_id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL
);
