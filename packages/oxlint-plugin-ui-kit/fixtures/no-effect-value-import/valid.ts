import type { Effect } from "effect";
import { type Schema } from "effect";
import type { HttpClient } from "@effect/platform";
export type { Layer } from "effect/Layer";
import { createModel } from "@alecsibilia/ui-kit/view";
export const x = createModel as unknown as Effect.Effect<Schema.Schema<string>>;
export type C = HttpClient.HttpClient;
