import { For, Match } from "@alecsibilia/ui-kit/view";
import { Stack } from "@alecsibilia/ui-kit/ui";
import type { JSX } from "@alecsibilia/ui-kit/ui/html";
import type { Plan } from "../schemas/planner.schema";
import { GearIcon } from "./gear-icon.component";

export const parts = [For, Match, Stack, GearIcon];
export type Parts = [JSX.Element, Plan];
