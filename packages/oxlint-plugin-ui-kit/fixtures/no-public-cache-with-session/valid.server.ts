import { Effect } from "effect";
import { createQueryRegistry } from "@alecsibilia/ui-kit/view";
import { GET, privateCache, publicCache } from "@alecsibilia/ui-kit/server";
import { Session } from "./services.ts";
import { getCatalogProgram, getMyPlanProgram } from "./session-programs.ts";

// Public, non-personal read: may be edge-cached.
export const loadCatalog = GET((id: string) => getCatalogProgram(id), { cache: publicCache(300) });

// Personal read: no cache policy, or an explicitly private one.
export const loadMyPlan = GET((id: string) => getMyPlanProgram(id), { cache: privateCache() });
export const loadMine = GET(
  () => Effect.gen(function* () {
    return yield* Session;
  }),
  { cache: { scope: "private", maxAge: 60 } },
);

export const registry = createQueryRegistry({ id: "x", queries: {
  catalog: { run: loadCatalog, cache: { scope: "public", sMaxAge: 60 } },
  mine: { run: loadMine, cache: "private, no-store" },
} });

export const disabled = GET(() => getMyPlanProgram("x"), { cache: publicCache(0) });
export const message = "public endpoints decode their input, max-age is set by the kit";

declare const runRead: (...args: unknown[]) => unknown;
export const catalogPolicy = { _tag: "Shared", maxAgeSec: 10, staleWhileRevalidateSec: 60, tags: () => ["catalog"] };
export const readCatalog = () => runRead({ policy: catalogPolicy, program: getCatalogProgram("c") });
export const readMine = () => runRead({ policy: { _tag: "Private" }, program: getMyPlanProgram("p") });
export const readMine2 = () => runRead({ policy: { _tag: "Private", maxAgeSec: 5 }, program: getMyPlanProgram("p") });

import { READ_CACHE } from "./read-cache.ts";
export const r1 = () => runRead({ policy: READ_CACHE.loadCatalog, program: getCatalogProgram("c") });
export const r2 = () => runRead({ policy: READ_CACHE.loadMyPlan, program: getMyPlanProgram("p") });
export const r3 = () => runRead({ policy: READ_CACHE.loadOff, program: getMyPlanProgram("p") });
