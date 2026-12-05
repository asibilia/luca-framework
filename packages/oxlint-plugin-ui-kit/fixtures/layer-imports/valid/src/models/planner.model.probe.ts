import { story } from "@alecsibilia/ui-kit/test";
import { PlannerWorkspace } from "../views/planner-workspace.tsx";
import { load } from "../server/functions/planner.server.ts";
export const used = [story, PlannerWorkspace, load];
