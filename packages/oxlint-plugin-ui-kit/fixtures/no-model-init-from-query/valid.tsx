import { createModel, Query } from "@alecsibilia/ui-kit/view";
import { Text } from "@alecsibilia/ui-kit/ui";
import { init, initFrom, label, update } from "./plan.model.ts";
import { queries } from "./queries.ts";

// Server data reaches the model as Messages (`listens`); init holds only
// local drafts and flags (route params, constants).
export function Page(props: { readonly planId: string }) {
  const [draft] = createModel({ init: () => init(props.planId), update });
  return (
    <Query
      query={queries.plan}
      input={props.planId}
      ok={(plan) => <Viewer plan={plan} title={label(draft())} />}
    />
  );
}

export function Viewer(props: { readonly plan: { readonly name: string }; readonly title: string }) {
  const [ui] = createModel({ init: () => initFrom(props.title), update });
  return <Text>{props.plan.name}{String(ui())}</Text>;
}

export function Other() {
  const plan = "local";
  const [m] = createModel({ init: () => initFrom(plan), update });
  return <Text>{String(m())}</Text>;
}
