import { Effect } from "effect";
export default { run: () => Effect.runPromise(Effect.succeed(1)) };
