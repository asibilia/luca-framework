import { defineBrowserTasks } from "@alecsibilia/ui-kit/logic";
export const browserTasks = defineBrowserTasks({
  sim: {
    load: () => import("./browser-tasks/planner-sim.task.lazy.ts"),
    workers: { sim: { wasm: true } },
  },
  tooltips: { load: () => import("./browser-tasks/planner-tooltips.task.lazy"), once: "document" },
});
