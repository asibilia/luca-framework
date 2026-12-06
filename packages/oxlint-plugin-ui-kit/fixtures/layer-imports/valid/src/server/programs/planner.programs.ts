import { decodeInput } from "@alecsibilia/ui-kit/server";
import { Plan } from "../../schemas/planner.schema.ts";
import { PlanRepo } from "../services/planner.services.ts";
export const loadPlanProgram = (raw: unknown) => PlanRepo.get(decodeInput({ schema: Plan, what: "plan" })(raw));
