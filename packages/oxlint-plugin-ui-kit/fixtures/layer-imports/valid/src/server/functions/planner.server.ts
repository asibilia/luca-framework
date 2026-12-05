"use server";
import { runApp } from "@alecsibilia/ui-kit/server";
import { AppLayer } from "../layer.ts";
import { loadPlanProgram } from "../programs/planner.programs.ts";
export const loadPlan = (raw: unknown) => runApp(loadPlanProgram(raw), AppLayer);
