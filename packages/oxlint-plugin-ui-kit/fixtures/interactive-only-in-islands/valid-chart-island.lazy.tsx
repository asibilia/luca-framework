import { createModel } from "@alecsibilia/ui-kit/view";
import { Button } from "@alecsibilia/ui-kit/ui";
import { init, update } from "./chart.model.ts";

// A client-only island module (`-island.lazy.tsx`): island code.
export default function ChartIsland() {
  const [chart, send] = createModel({ init, update });
  return <Button onClick={() => send({ _tag: "Zoomed" })}>{chart().label}</Button>;
}
