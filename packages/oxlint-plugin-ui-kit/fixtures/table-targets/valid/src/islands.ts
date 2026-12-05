import { defineIslands } from "@alecsibilia/ui-kit/logic";
const wake = "visible" as const;
export const islands = defineIslands({
  planner: { wake: "load", load: () => import("./islands/planner-island.tsx") },
  chart: { wake: "visible", load: () => import("./islands/planner-chart-island.lazy.tsx") },
  explorer: { wake: "idle", load: () => import("./islands/planner-explorer-island.lazy") },
  computed: { wake, load: () => import("./islands/planner-other-island.tsx") },
});
