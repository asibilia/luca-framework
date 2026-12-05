CREATE TABLE planItems (
    itemId TEXT PRIMARY KEY,
    slot_name TEXT NOT NULL
);

ALTER TABLE planItems ADD COLUMN savedAt TEXT;
