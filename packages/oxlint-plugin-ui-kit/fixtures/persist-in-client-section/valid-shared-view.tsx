import { Island } from "@alecsibilia/ui-kit/view";
import { islands } from "./islands.ts";

// Not a route's page: not checked (which pages use it is not visible here).
export function Badge() {
  return <Island of={islands.presence} persist props={{ room: "plan:x" }} />;
}
