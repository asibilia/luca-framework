import { Island } from "@alecsibilia/ui-kit/view";
import { islands } from "./islands.ts";

export default function PlanPage() {
  return <Island of={islands.presence} persist={true} props={{ room: "plan:x" }} />;
}
