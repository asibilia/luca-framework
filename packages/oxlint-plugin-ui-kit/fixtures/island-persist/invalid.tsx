import { Island } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { islands } from "./islands.ts";

declare const keep: boolean;

export function Page() {
  return (
    <>
      <Island of={islands.presence} persist={keep} props={{ room: "r" }} />{/* expect */}
      <Island wake="visible" load={() => import("./x-island.lazy.tsx")} persist props={{}} fallback={null} />{/* expect */}
      <Card title="x" persist />{/* expect */}
    </>
  );
}
