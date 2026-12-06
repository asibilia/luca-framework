import { Island } from "@alecsibilia/ui-kit/view";
import { islands } from "./islands.ts";

// Prerendered: no client section in effect.
export default function DocsPage() {
  return <Island of={islands.presence} persist props={{ room: "docs" }} />; // expect
}
