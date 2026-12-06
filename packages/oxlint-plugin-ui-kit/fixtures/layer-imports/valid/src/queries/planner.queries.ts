import { createQueryRegistry } from "@alecsibilia/ui-kit/logic";
import type { Plan } from "../schemas/planner.schema.ts";
import { loadPlan } from "../server/functions/planner.server.ts";
export const plannerQueries = createQueryRegistry({ id: "planner", queries: { loadPlan } });
export type P = Plan;
