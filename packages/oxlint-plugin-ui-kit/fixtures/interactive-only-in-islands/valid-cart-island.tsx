import { createModel, Island, usePageModel } from "@alecsibilia/ui-kit/view";
import { LiveCursors } from "@alecsibilia/ui-kit/live/cursors";
import { Button, Card, Dialog, PointerDrag, Tooltip } from "@alecsibilia/ui-kit/ui";
import { ChartHandle } from "@alecsibilia/ui-kit/ui/chart";
import { cartModel, init, update } from "./page.model.ts";

// An island module: client JS, everything interactive is allowed.
export default function CartIsland(props: { readonly count: number; readonly send: (m: unknown) => void }) {
  const [cart, send] = usePageModel(cartModel);
  const [local, sendLocal] = createModel({ init, update });
  return (
    <Card title={cart().title}>
      <Button onClick={() => send({ _tag: "Added" })}>Add {props.count}</Button>
      <Button onClick={() => sendLocal({ _tag: "Toggled" })}>{local().label}</Button>
      <Button onClick={() => props.send({ _tag: "Closed" })}>Close</Button>
      <Island wake="visible" load={() => import("./chart-island.lazy.tsx")} props={{ count: props.count }} send={send} fallback={<Card title="chart" />} />
      <LiveCursors room={cart().room} />
      <Dialog open={cart().helpOpen} title="Help" onClose={() => send({ _tag: "HelpClosed" })}>
        <Button onClick={() => send({ _tag: "HelpClosed" })}>Got it</Button>
      </Dialog>
      <Tooltip label="Info" text="Prices include tax" />
      <PointerDrag label="Weight" valueLabel="Weight value" value={props.count} min={0} max={9} step={1} onDrop={(value) => send({ _tag: "Weighed", value })} />
      <ChartHandle id="weight" label="Weight" x={10} y={20} value={props.count} min={0} max={9} step={1} onDrop={(at) => send({ _tag: "Moved", x: at.x, y: at.y })} />
    </Card>
  );
}
