import { usePageModel } from "@alecsibilia/ui-kit/view";
import { LiveCursors } from "@alecsibilia/ui-kit/live/cursors";
import { commands } from "../commands/planner.commands.ts";
import { plannerPage } from "../page-models/planner.page-model.ts";
import { PlannerWorkspace } from "../views/planner-workspace.tsx";
export const loadChart = () => import("./planner-chart-island.lazy.tsx");
export default function PlannerIsland() {
  const [plan] = usePageModel(plannerPage);
  return <PlannerWorkspace plan={plan()} cursors={LiveCursors} commands={commands} />;
}
