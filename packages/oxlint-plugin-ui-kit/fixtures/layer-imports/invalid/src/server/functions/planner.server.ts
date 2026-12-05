"use server";
import { PlanRepo } from "../services/planner.services.ts"; // expect
import { hooks } from "../room-hooks.ts"; // expect
import { Card } from "@alecsibilia/ui-kit/ui"; // expect
export const loadPlan = (raw: unknown) => [raw, PlanRepo, hooks, Card];
