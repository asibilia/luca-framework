import { Effect } from "effect";
import { createQueryRegistry } from "@alecsibilia/ui-kit/view";
import { GET, publicCache } from "@alecsibilia/ui-kit/server";
import { Session } from "./services.ts";
import { getCatalogProgram, getMineIndirect, getMyPlanProgram } from "./session-programs.ts";

export const loadMyPlan = GET((id: string) => getMyPlanProgram(id), { cache: publicCache(300) }); // expect
export const loadIndirect = GET((id: string) => getMineIndirect(id), {
  cache: { maxAge: 60 }, // expect
});

const whoAmI = Effect.gen(function* () {
  return yield* Session;
});
export const loadMe = GET(() => whoAmI, { headers: { "Cache-Control": "public, max-age=60" } }); // expect

export const registry = createQueryRegistry("x", {
  catalog: { run: () => getCatalogProgram("c"), cache: { scope: "public", sMaxAge: 60 } },
  me: { run: () => whoAmI, cache: { public: true } }, // expect
  plan: { run: () => getMyPlanProgram("p"), cache: "s-maxage=30" }, // expect
});

// The kit's ReadCachePolicy shape (`@alecsibilia/ui-kit/server`), declared next to the program.
export const myPlanPolicy = { _tag: "Shared", maxAgeSec: 10, staleWhileRevalidateSec: 60, tags: () => [] }; // expect
export const readMyPlan = () => runRead(getMyPlanProgram("p"), myPlanPolicy);
declare const runRead: (...args: unknown[]) => unknown;

import { READ_CACHE } from "./read-cache.ts";
export const r1 = () => runRead(getMyPlanProgram("p"), READ_CACHE.loadCatalog); // expect
export const r2 = () => runRead(whoAmI, READ_CACHE.loadInline); // expect
const LOCAL = { mine: shared<string>(10, 60, () => []) }; // expect
declare const shared: <A>(a: number, b: number, t: () => readonly string[]) => A;
export const r3 = () => runRead(getMineIndirect("p"), LOCAL.mine); // expect
import { getAccountProgram } from "./session-programs.ts";
export const r4 = () => runRead(READ_CACHE.loadCatalog, getAccountProgram()); // expect
