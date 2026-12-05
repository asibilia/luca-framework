import { Schema } from "effect";
import * as S from "effect/Schema";

export const Plan = Schema.Struct({
  _tag: Schema.Literal("Plan"),
  plan_id: Schema.String,
  saved_at: Schema.Number,
  message: Schema.String,
  v2: Schema.Number,
  "display_name": Schema.String,
});
const extra = { retry_after_sec: Schema.Number };
export const Spread = S.Struct({ ...extra, ["computedKey"]: S.String });
export class SaveConflict extends Schema.TaggedError<SaveConflict>()("SaveConflict", {
  expected_version: Schema.Number,
}) {}
export class Character extends Schema.Class<Character>("Character")({ character_name: Schema.String }, { description: "A character" }) {}
export const Event = Schema.TaggedUnion({ SavedAt: { saved_at: Schema.Number } });
// Not wire keys: options objects and non-Schema calls.
export const options = { debounceMs: 300 };
const Other = { Struct: (fields: object) => fields };
export const notSchema = Other.Struct({ camelKey: 1 });
