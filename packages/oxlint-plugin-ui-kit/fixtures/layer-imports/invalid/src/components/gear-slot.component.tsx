import { For, Show } from "@alecsibilia/ui-kit/view"; // expect
import { planner } from "../models/planner.model"; // expect
import { planSchema } from "../schemas/planner.schema"; // expect

export const parts = [For, Show, planner, planSchema];
