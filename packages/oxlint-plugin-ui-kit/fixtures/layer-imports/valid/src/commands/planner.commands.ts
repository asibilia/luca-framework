import { defineCommands } from "@alecsibilia/ui-kit/logic";
import { plannerMutations } from "../mutations/planner.mutations.ts";
import { update } from "../models/planner.model.ts";
export const commands = defineCommands({ update, save: plannerMutations.saveDraft });
