import { definePageModel } from "@alecsibilia/ui-kit/logic";
import { commands } from "../commands/planner.commands.ts";
import { init, update } from "../models/planner.model.ts";
import { plannerQueries } from "../queries/planner.queries.ts";
export const plannerPage = definePageModel({ name: "planner", init, update, commands, reads: plannerQueries });
