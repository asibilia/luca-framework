import { defineBrowserTasks } from "@alecsibilia/ui-kit/logic";
export const browserTasks = defineBrowserTasks({
  math: { load: () => import("./lib/planner-math.ts") }, // expect
  unsuffixed: { load: () => import("./browser-tasks/planner-sim.ts") }, // expect
  island: { load: () => import("./islands/planner-chart-island.lazy.tsx") }, // expect
});
