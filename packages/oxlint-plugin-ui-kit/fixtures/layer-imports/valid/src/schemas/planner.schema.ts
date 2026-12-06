import { Schema } from "effect";
import { GEAR } from "../lib/gear-catalog.ts";
import { Id } from "./ids.schema.ts";
export const Plan = Schema.Struct({ plan_id: Id, gear: Schema.Literal(...GEAR) });
