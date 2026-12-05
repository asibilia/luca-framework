// Helper module (not a fixture itself): a Session wrapper one import away.
import { Effect } from "effect";
import { Session } from "./services.ts";

export const requireSession = Effect.gen(function* () {
  return yield* Session;
});
