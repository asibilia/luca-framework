-- The spike's server state, which used to live in module-level variables
-- (a plans Map and two counters). Applied by Alchemy on deploy
-- (`migrations: './migrations'`) and locally by `bun run db:migrate:local`.

-- Saved gear plans. `slots` is the SlotLoadout as JSON; `saved_at` is an
-- ISO-8601 UTC timestamp (formatted for display on read).
CREATE TABLE plans (
    plan_id TEXT PRIMARY KEY,
    character_name TEXT NOT NULL,
    version INTEGER NOT NULL,
    slots TEXT NOT NULL,
    saved_at TEXT NOT NULL
);

INSERT INTO plans (plan_id, character_name, version, slots, saved_at)
VALUES (
    'voltar-main',
    'Voltar',
    1,
    '{"head":"helm-stormcaller","chest":"chest-cyclone","weapon":"wep-claw-chromaggus","trinket":"trinket-neltharion"}',
    '2026-12-04T00:00:00.000Z'
);

-- Monotonic counters bumped with `UPDATE ... RETURNING` (one row write per
-- bump): the telemetry run number and the live feed's tick.
CREATE TABLE counters (
    name TEXT PRIMARY KEY,
    value INTEGER NOT NULL
);

INSERT INTO counters (name, value) VALUES ('telemetry_run', 0), ('feed_tick', 0);
