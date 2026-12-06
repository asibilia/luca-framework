import { createModel, createServerValue, For, Query } from "@alecsibilia/ui-kit/view";
import { Button, Text } from "@alecsibilia/ui-kit/ui";
import { badge, init, update } from "./feed.model.ts";
import * as Feed from "./other.model.ts";
import { queries } from "./queries.ts";

export function Panel() {
  const [feed, send] = createModel({ init, update });
  const helper = () => 1;
  const unused = helper();
  const label = () => badge(false, feed()).label;
  const count = () => feed().rows.length;
  const renderedAt = createServerValue(() => 0);
  return (
    <Query
      query={queries.feed}
      input={{ id: feed().id }}
      ok={(data, meta) => (
        <Text tone={badge(meta.isPending(), data).tone}>{Feed.label(feed())}</Text>
      )}
    >
      <For each={feed().rows} keyed={(row) => row.id}>
        {(row) => <Button onClick={() => send({ _tag: "Picked", id: row().id })}>{row().name}</Button>}
      </For>
      <Button onClick={() => send({ _tag: "Saved", n: unused })}>{`${label()} ${count()} ${renderedAt()}`}</Button>
    </Query>
  );
}

export function Child(props: { readonly send: (m: unknown) => void; readonly n: number }) {
  return <Button onClick={() => props.send({ _tag: "Clicked", n: props.n })}>{`${props.n}`}</Button>;
}
