import { createModel, createServerValue } from "@alecsibilia/ui-kit/view";
import { initModel, update, badge, stepAt } from "./x.model.ts";

export function Panel(props: { readonly n: number; readonly content: { readonly steps: readonly string[] } }) {
  type Local = { readonly id: string };
  const [state, send] = createModel({ init: initModel, update });
  const renderedAt = createServerValue(() => 0);
  const steps = props.content.steps;
  const current = () => stepAt(props.content.steps, props.n);
  const label = () => badge(state());
  return <Text>{label()}{current()}{renderedAt()}{steps}</Text>;
}
// Not a component: no JSX, lower-case.
export function helper(n: number) {
  let total = 0;
  total += n;
  return total;
}
export const Row = (props: any) => <Text>{props.x}</Text>;
