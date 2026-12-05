-- camelCase in a comment is fine: savedAt
CREATE TABLE plans (
    plan_id TEXT PRIMARY KEY,
    saved_at TEXT NOT NULL,
    PRIMARY KEY (plan_id)
);

ALTER TABLE plans ADD COLUMN character_name TEXT;
