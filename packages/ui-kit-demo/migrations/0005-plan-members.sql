-- Live rooms (multiplayer round): who may edit a plan's collaborative
-- notes, and the notes' plain-text copy.
--
-- `plans.notes`: the text of the plan room's `notes` Yjs doc, written by
-- the room Durable Object's debounced `persist` hook (the documented
-- exception to "writes are mutations"), so `loadPlan` / SSR / no-JS readers
-- see the notes. The live doc itself lives in the room's SQLite.
ALTER TABLE plans ADD COLUMN notes TEXT NOT NULL DEFAULT '';

-- Demo policy for `authorize(user, room, "edit")`: the plan's owner and
-- invited members. `role` is 'owner' or 'editor'. Demo-grade: a plan with
-- no owner yet (the seeded one) is claimed by the first signed-in user who
-- invites someone (`invitePlanMember`).
CREATE TABLE plan_members (
    plan_id TEXT NOT NULL REFERENCES plans (plan_id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'editor')),
    added_at TEXT NOT NULL,
    PRIMARY KEY (plan_id, user_id)
);

CREATE INDEX plan_members_user_id ON plan_members (user_id);
CREATE UNIQUE INDEX plan_members_one_owner ON plan_members (plan_id) WHERE role = 'owner';
