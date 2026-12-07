import { Effect } from "effect";
import { ok } from "@alecsibilia/ui-kit/logic";
import { defineBrowserTask } from "@alecsibilia/ui-kit/tasks";
import type { Plan } from "../schemas/planner.schema.ts";
import { clamp } from "../lib/planner-math.ts";
export default defineBrowserTask({
  run: async ({ input }: { readonly input: Plan }) => ok(clamp(await Effect.runPromise(Effect.succeed(input.n)))),
});
