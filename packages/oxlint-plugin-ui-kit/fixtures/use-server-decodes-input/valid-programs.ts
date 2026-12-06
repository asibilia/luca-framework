// No "use server" here: these are the delegates endpoints call. Each must
// decode its raw argument first, looking through `Effect.gen`.
import { Effect } from "effect";
export const getPlanProgram = (raw: unknown) =>
  Effect.gen(function* () {
    const planId = yield* decodeInput({ schema: LoadPlanInput, what: "plan id" })(raw);
    const repo = yield* PlanRepo;
    return yield* repo.getPlan(planId);
  });
export function saveDraftProgram(raw: unknown) {
  const input = Schema.decodeUnknown(SaveDraftInput)(raw);
  return Effect.flatMap(input, (i) => save(i));
}
export const listProgram = () => Effect.succeed([]);
// Not a delegate name: not checked.
export const helper = (raw: unknown) => raw;
