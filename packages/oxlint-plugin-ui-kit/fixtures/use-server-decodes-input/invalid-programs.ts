import { Effect } from "effect";
export const getPlanProgram = (raw: unknown) => // expect
  Effect.gen(function* () {
    const repo = yield* PlanRepo;
    return yield* repo.getPlan(raw as string);
  });
export function saveDraftProgram(raw: unknown) { // expect
  return save(raw);
}
