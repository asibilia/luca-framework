import { Island } from "@alecsibilia/ui-kit/view";
import { Page } from "@alecsibilia/ui-kit/ui";
import { islands } from "../islands.ts";
import type { AppRoutes } from "../routes.ts";
import { PlannerWorkspace } from "../views/planner-workspace.tsx";
export type R = AppRoutes;
export default function PlanDetailPage() {
  return <Page><Island of={islands.planner} props={{}} /><PlannerWorkspace /></Page>;
}
