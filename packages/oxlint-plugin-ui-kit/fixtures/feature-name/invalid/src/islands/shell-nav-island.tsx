import { PlannerWorkspace } from "../views/planner-workspace.tsx"; // expect
import { save } from "../commands/planner.commands.ts"; // expect
export const loadChart = () => import("./planner-chart-island.lazy.tsx"); // expect
import { navItems } from "../models/shell.model.ts";
export const used = [PlannerWorkspace, save, navItems];
