import PlanDetail from "./pages/plan-detail-page.tsx"; // expect
import { Session } from "@alecsibilia/ui-kit/server"; // expect
export const routes = { Plan: { path: "/plan", page: PlanDetail, session: Session } };
