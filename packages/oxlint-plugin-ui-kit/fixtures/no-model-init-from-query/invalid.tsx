import { createModel, Query } from "@alecsibilia/ui-kit/view";
import { Text } from "@alecsibilia/ui-kit/ui";
import { init, initFrom, update } from "./plan.model.ts";
import { queries } from "./queries.ts";

export function Page() {
  return (
    <Query
      query={queries.plan}
      input="p1"
      ok={(plan) => {
        const slots = plan.slots;
        const [draft] = createModel({
          init: () => initFrom(slots), // expect
          update,
        });
        return <Editor plan={plan} title="x" />;
      }}
    />
  );
}

export function Inline() {
  return (
    <Query
      query={queries.plan}
      input="p1"
      ok={({ name }) => <Text>{String(createModel({ init: initFrom(name), update }))}</Text>} // expect
    />
  );
}

export function Editor(props: { readonly plan: unknown; readonly title: string }) {
  const [draft] = createModel({
    init: () => initFrom(props.plan), // expect
    update,
  });
  const [other] = createModel({ init: () => init(props.title), update });
  return <Text>{String(draft())}{String(other())}</Text>;
}
