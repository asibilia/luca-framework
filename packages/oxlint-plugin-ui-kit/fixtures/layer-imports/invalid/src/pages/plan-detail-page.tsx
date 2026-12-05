import { routes } from "../routes.ts"; // expect
import { save } from "../commands/planner.commands.ts"; // expect
import Planner from "../islands/planner-island.tsx"; // expect
export default function PlanDetailPage() {
  return <Planner routes={routes} save={save} />;
}
