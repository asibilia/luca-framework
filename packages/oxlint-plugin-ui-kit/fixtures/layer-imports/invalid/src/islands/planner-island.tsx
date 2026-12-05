import Chart from "./planner-chart-island.lazy.tsx"; // expect
import { CodeEditor } from "@alecsibilia/ui-kit/ui/code-editor"; // expect
import { renderPage } from "@alecsibilia/ui-kit/render"; // expect
export const loadShell = () => import("./shell-island.tsx"); // expect
export default function PlannerIsland() {
  return <Chart editor={CodeEditor} render={renderPage} />;
}
