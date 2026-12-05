import { createModel, Island } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { init, update } from "./host.model.ts";

function format(n: number) {
  return `${n}`;
}
const pick = (id: string) => id;

export function Host(props: { readonly sendUp: (m: unknown) => void }) {
  const [state, send] = createModel({ init, update });
  return (
    <>
      <Island
        wake="load"
        load={() => import("./a-island.lazy.tsx")}
        props={{
          onPick: (id: string) => send({ _tag: "Picked", id }), // expect
          format, // expect
          pick: pick, // expect
          when: new Date(0), // expect
          pattern: /a+/, // expect
          big: 10n, // expect
          missing: undefined, // expect
          state, // expect
          send, // expect
          up: props.sendUp, // expect
          nested: { rows: [1, 2, () => 3] }, // expect
          label: <Card title="x" />, // expect
          method() { // expect
            return 1;
          },
        }}
        send={(m: unknown) => send(m)} // expect
        fallback={<Card title="fallback" />}
      />
      <Island wake="load" load={() => import("./b-island.lazy.tsx")} props={send} fallback={<Card title="b" />} /> {/* expect */}
    </>
  );
}
