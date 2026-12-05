import { usePageModel } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { PlannerView } from "./valid-table-view.tsx";
import { plannerPage } from "./page.model.ts";

// Reached from the island table (not named *-island.tsx): island code.
export default function PlannerIsland() {
  const [plan, send] = usePageModel(plannerPage);
  return <Card title={plan().title}><PlannerView send={send} /></Card>;
}
