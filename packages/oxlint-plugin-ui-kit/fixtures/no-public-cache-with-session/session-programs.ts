// Helper module (not a fixture itself): one program uses Session, one does not.
import { Effect } from "effect";
import { Session } from "./services.ts";

export const getMyPlanProgram = (id: string) =>
  Effect.gen(function* () {
    const session = yield* Session;
    return { id, user: session.userId };
  });

export const getCatalogProgram = (id: string) => Effect.succeed({ id });

export const getMineIndirect = (id: string) => getMyPlanProgram(id);

import { requireSession } from "./session-helpers.ts";
export const getAccountProgram = () => Effect.map(requireSession, (s) => s);
