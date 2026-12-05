import { defineIslands } from "@alecsibilia/ui-kit/logic";
export const islands = defineIslands({
  planner: { wake: "load", load: () => import("./islands/planner-island.lazy.tsx") }, // expect
  chart: { wake: "interaction", load: () => import("./islands/planner-chart-island.tsx") }, // expect
  view: { wake: "load", load: () => import("./views/planner-workspace.tsx") }, // expect
  page: { wake: "load", load: () => import("./islands/planner.tsx") }, // expect
});
