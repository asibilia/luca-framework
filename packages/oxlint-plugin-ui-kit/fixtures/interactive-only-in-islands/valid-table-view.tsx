import { Button } from "@alecsibilia/ui-kit/ui";

// Imported by a table entry: island code too.
export function PlannerView(props: { readonly send: (m: unknown) => void }) {
  return <Button onClick={() => props.send({ _tag: "Saved" })}>Save</Button>;
}
