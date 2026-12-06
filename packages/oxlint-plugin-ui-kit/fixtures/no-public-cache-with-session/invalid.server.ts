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

export const registry = createQueryRegistry({ id: "x", queries: {
  catalog: { run: () => getCatalogProgram("c"), cache: { scope: "public", sMaxAge: 60 } },
  me: { run: () => whoAmI, cache: { public: true } }, // expect
  plan: { run: () => getMyPlanProgram("p"), cache: "s-maxage=30" }, // expect
} });

// The kit's ReadCachePolicy shape (`@alecsibilia/ui-kit/server`), declared next to the program.
export const myPlanPolicy = { _tag: "Shared", maxAgeSec: 10, staleWhileRevalidateSec: 60, tags: () => [] }; // expect
export const readMyPlan = () => runRead({ policy: myPlanPolicy, program: getMyPlanProgram("p") });
declare const runRead: (...args: unknown[]) => unknown;

import { READ_CACHE } from "./read-cache.ts";
export const r1 = () => runRead({ policy: READ_CACHE.loadCatalog, program: getMyPlanProgram("p") }); // expect
export const r2 = () => runRead({ policy: READ_CACHE.loadInline, program: whoAmI }); // expect
const LOCAL = { mine: shared<string>(10, 60, () => []) }; // expect
declare const shared: <A>(a: number, b: number, t: () => readonly string[]) => A;
export const r3 = () => runRead({ policy: LOCAL.mine, program: getMineIndirect("p") }); // expect
import { getAccountProgram } from "./session-programs.ts";
export const r4 = () => runRead({ policy: READ_CACHE.loadCatalog, program: getAccountProgram() }); // expect
// A runner of the app's own with positional arguments is checked too.
export const r5 = () => runRead(READ_CACHE.loadCatalog, getAccountProgram()); // expect
