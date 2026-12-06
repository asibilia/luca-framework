import { createModel } from "@alecsibilia/ui-kit/view";
import { useLocal } from "./local.ts";

export function Panel(props: any) {
  const label = props.n + 1; // expect
  let count = 0; // expect
  if (props.n) count = 1; // expect
  for (const x of props.xs) count += x; // expect
  const [a, b] = useLocal(); // expect
  const { n } = props; // expect
  const items = [props.a, props.b]; // expect
  const pick = (x: number) => x * 2; // expect
  const block = () => { return 1; }; // expect
  function inner() { return 2; } // expect
  console.log(props); // expect
  const [state, send] = createModel({ init: () => ({}), update: (m: any) => m });
  return <Text>{label}{count}{a}{b}{n}{items}{pick(1)}{block()}{inner()}{state()}{send}</Text>;
}
export const Arrow = (props: any) => {
  const x = String(props.n); // expect
  return <Text>{x}</Text>;
};
