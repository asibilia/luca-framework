import { kitLayer } from "@alecsibilia/ui-kit/server";
import { PlanRepo } from "./services/planner.services.ts";
export const AppLayer = [kitLayer, PlanRepo];
