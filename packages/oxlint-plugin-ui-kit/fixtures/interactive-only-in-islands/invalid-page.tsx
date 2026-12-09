import { createModel, Form, FormField, Island, usePageModel } from "@alecsibilia/ui-kit/view";
import { CollabText } from "@alecsibilia/ui-kit/elements/editor";
import { LiveCursors } from "@alecsibilia/ui-kit/live/cursors";
import { Button, Card, Dialog, PointerDrag, TextInput, Tooltip } from "@alecsibilia/ui-kit/ui";
import { ChartHandle } from "@alecsibilia/ui-kit/ui/chart";
import { accountMutations } from "./account.mutations.ts";
import { cartModel, formIdle, init, update } from "./page.model.ts";

// A static page: rendered inside <NoHydration>, no JS ships for this file.
export interface ShopPageProps { readonly id: string }
export default function ShopPage(props: { readonly sendPicked: (m: unknown) => void }) {
  const [local, sendLocal] = createModel({ init, update }); // expect
  const [cart, send] = usePageModel(cartModel);
  const shout = () => send({ _tag: "Shouted" }); // expect
  return (
    <Card title={cart().title}>
      <Button onClick={() => send({ _tag: "Added" })}>Add</Button> {/* expect */}
      <TextInput value={local().draft} onInput={(v) => sendLocal({ _tag: "Typed", v })} /> {/* expect */}
      <Button onClick={() => props.sendPicked({ _tag: "Picked" })}>Pick</Button> {/* expect */}
      <Form mutation={accountMutations.rename} status={formIdle} onSubmit={(fields) => send({ _tag: "Renamed", fields })}> {/* expect */}
        <FormField name="displayName" label="Name" />
      </Form>
      <Island // expect
        wake="load"
        load={() => import("./cart-island.lazy.tsx")}
        props={{ count: cart().count }}
        send={send}
        fallback={<Button onClick={() => send({ _tag: "Early" })}>Open cart</Button>} // expect
      />
      <LiveCursors room={cart().room} /> {/* expect */}
      <CollabText doc={cart().doc} send={send} label="Notes" placeholder="" readOnlyPlaceholder="" /> {/* expect */}
      <Dialog open={cart().helpOpen} title="Help" /> {/* expect */}
      <Tooltip label="Info" text="Prices include tax" /> {/* expect */}
      <PointerDrag label="Weight" valueLabel="Weight value" value={cart().count} min={0} max={9} step={1} /> {/* expect */}
      <ChartHandle id="weight" label="Weight" x={10} y={20} value={cart().count} min={0} max={9} step={1} /> {/* expect */}
      {shout.name}
    </Card>
  );
}
