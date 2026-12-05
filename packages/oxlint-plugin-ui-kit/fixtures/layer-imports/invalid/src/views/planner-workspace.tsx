import { loadPlan } from "../server/functions/planner.server.ts"; // expect
import { routes } from "../routes.ts"; // expect
import { save } from "../commands/planner.commands.ts"; // expect
export const PlannerWorkspace = () => <Card title={String([loadPlan, routes, save])} />;
