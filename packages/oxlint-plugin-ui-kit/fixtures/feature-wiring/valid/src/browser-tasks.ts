export const browserTasks = {
  sim: {
    load: () => import("./browser-tasks/planner-sim.task.lazy.ts"),
    workers: { plannerSim: { wasm: false } },
  },
};
