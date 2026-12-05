import { plannerPage } from "../page-models/planner.page-model.ts";
export const loadChart = () => import("./planner-chart-island.lazy.tsx");
export default function PlannerIsland() { return plannerPage; }
