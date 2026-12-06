import { createModel, For } from "@alecsibilia/ui-kit/view";
import { Button, Text } from "@alecsibilia/ui-kit/ui";
import { format } from "./format.ts";
import { init, update } from "./feed.model.ts";

export function Panel(props: { readonly onFix: () => void; readonly at: number }) {
  const [feed, send] = createModel({ init, update });
  const total = () => format(feed().rows.length);
  return (
    <>
      <Text>{format(props.at)}</Text> {/* expect */}
      <Text>{`${total()} rows`}</Text> {/* expect */}
      <Text>{feed().rows.map((r) => r.name).join(", ")}</Text> {/* expect 2 */}
      <Text>{JSON.stringify(feed())}</Text> {/* expect */}
      <Text>{feed({ fresh: true }).id}</Text> {/* expect */}
      <For each={feed().rows} keyed={(row) => row.id}>
        {(row) => <Text>{row().name.toUpperCase()}</Text>} {/* expect */}
      </For>
      <Button onClick={() => props.onFix()}>Fix</Button> {/* expect */}
      <Button onClick={() => send({ _tag: "Saved", at: Date.now() })}>Save</Button> {/* expect */}
    </>
  );
}
