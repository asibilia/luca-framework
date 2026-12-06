import { Query } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { islands } from "../islands.ts";
import { plannerQueries } from "../queries/planner.queries.ts";
import { PlannerRow } from "./planner-row.tsx";
export const PlannerWorkspace = () => <Card title="x"><Query read={plannerQueries.loadPlan} /><PlannerRow of={islands.planner} /></Card>;
