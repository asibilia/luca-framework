import { Island } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { draftStore } from "./drafts.ts";

export function Page() {
  // An unrelated `.hydrate()` method (restoring drafts) is fine.
  draftStore.hydrate();
  return (
    <Island wake="load" load={() => import("./x-island.lazy.tsx")} props={{}} fallback={<Card title="fallback" />} />
  );
}
