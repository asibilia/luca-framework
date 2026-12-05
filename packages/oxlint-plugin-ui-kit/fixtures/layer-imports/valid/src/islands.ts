import { defineIslands } from "@alecsibilia/ui-kit/logic";
export const islands = defineIslands({
  planner: { wake: "load", load: () => import("./islands/planner-island.tsx") },
});
