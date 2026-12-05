import { Island } from "@alecsibilia/ui-kit/view";
import { islands } from "./islands.ts";

export default function AccountPage() {
  return (
    <div>
      <Island of={islands.presence} props={{ room: "a" }} />
      <Island of={islands.presence} persist props={{ room: "b" }} /> {/* expect */}
    </div>
  );
}
