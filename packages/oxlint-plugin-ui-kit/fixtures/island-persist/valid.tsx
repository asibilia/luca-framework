import { Island } from "@alecsibilia/ui-kit/view";
import { islands } from "./islands.ts";

export function Page() {
  return (
    <>
      <Island of={islands.presence} persist props={{ room: "r" }} />
      <Island of={islands.presence} persist={true} props={{ room: "r" }} />
      <Island of={islands.presence} props={{ room: "r" }} />
    </>
  );
}
