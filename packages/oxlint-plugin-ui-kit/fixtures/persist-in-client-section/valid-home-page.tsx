import { Island } from "@alecsibilia/ui-kit/view";
import { islands } from "./islands.ts";

export default function HomePage() {
  return <Island of={islands.presence} persist props={{ room: "plan:x" }} />;
}
