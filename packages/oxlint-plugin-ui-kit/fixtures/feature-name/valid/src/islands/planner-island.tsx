import { PlannerWorkspace } from "../views/planner-workspace.tsx";
import { Panel } from "../views/planner/planner-blocked-panel.tsx";
import { navItems } from "../models/shell.model.ts";
import { save } from "../commands/planner.commands.ts";
export const used = [PlannerWorkspace, Panel, navItems, save];
