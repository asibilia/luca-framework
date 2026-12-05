import { Schema } from "effect";
import * as S from "effect/Schema";
import { Struct as Fields } from "effect/Schema";

export const Plan = Schema.Struct({
  plan_id: Schema.String,
  savedAt: Schema.Number, // expect
  "display-name": Schema.String, // expect
  Title: Schema.String, // expect
});
export const Member = S.TaggedStruct("Member", {
  userId: S.String, // expect
});
export const Draft = Fields({ expectedVersion: S.Number }); // expect
export class SaveConflict extends Schema.TaggedError<SaveConflict>()("SaveConflict", {
  actualVersion: Schema.Number, // expect
}) {}
export class Character extends Schema.Class<Character>("Character")({
  characterName: Schema.String, // expect
}) {}
export class Loaded extends Schema.TaggedClass<Loaded>()("Loaded", {
  loadedAt: Schema.Number, // expect
}) {}
export const Event = Schema.TaggedUnion({
  Saved: { savedAt: Schema.Number }, // expect
  Failed: { reason: Schema.String },
});
export const Nested = Schema.Struct({ inner: Schema.Struct({ innerKey: Schema.String }) }); // expect
