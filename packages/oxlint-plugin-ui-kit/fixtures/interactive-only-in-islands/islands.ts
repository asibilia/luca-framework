import { defineIslands } from "@alecsibilia/ui-kit/logic";
import type { ShopPageProps } from "./invalid-page.tsx";

// The fixture's island table: modules reached from here are island code.
export const islands = defineIslands({
  planner: { wake: "load", load: () => import("./valid-table-entry.tsx") },
});
export type { ShopPageProps };
