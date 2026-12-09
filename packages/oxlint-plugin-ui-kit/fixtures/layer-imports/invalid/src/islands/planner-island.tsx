import Chart from "./planner-chart-island.lazy.tsx"; // expect
import { CodeEditorSurface } from "@alecsibilia/ui-kit/elements/editor"; // expect
import { renderPage } from "@alecsibilia/ui-kit/render"; // expect
export const loadShell = () => import("./shell-island.tsx"); // expect
export default function PlannerIsland() {
  return <Chart editor={CodeEditorSurface} render={renderPage} />;
}
