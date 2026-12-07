import { Match } from "@alecsibilia/ui-kit/view"; // expect
import { Plan } from "../schemas/planner.schema.ts"; // expect
import { plannerQueries } from "../queries/planner.queries.ts"; // expect
import { PlannerWorkspace } from "../views/planner-workspace.tsx"; // expect
import type { PageProps } from "../pages/plan-detail-page.tsx"; // expect
import { matchTag } from "@alecsibilia/ui-kit"; // expect
import { route } from "@alecsibilia/ui-kit/router"; // expect
import { ChartBars } from "@alecsibilia/ui-kit/ui/chart"; // expect
export const used = [Match, Plan, plannerQueries, PlannerWorkspace, matchTag, route, ChartBars];
export type P = PageProps;
