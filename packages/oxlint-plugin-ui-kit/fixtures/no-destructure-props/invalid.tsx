export function BlockedPanel({ reason }: { reason: string }) { return <Text>{reason}</Text>; } // expect
export const Panel = ({ a }: { a: string }) => <Text>{a}</Text>; // expect
export const helperView = function ([x]: string[]) { return <Text>{x}</Text>; }; // expect
export const WithDefault = ({ a } = { a: "" }) => <Text>{a}</Text>; // expect
export const M = (p: any) => <Match on={p.s}>{{ Blocked: ({ reason }: any) => <BlockedPanel reason={reason} />, Ok: () => null }}</Match>; // expect
export const Q = (p: any) => <Query query={p.q} ok={({ name }: any) => name} error={{ X: ({ message }: any) => message }} />; // expect 2
export function Body(props: any) {
  const { a, b } = props; // expect
  return <Text>{a}{b}</Text>;
}
export function Named(item: any) {
  const [first] = item.list; // expect
  return <Text>{first}</Text>;
}
export const H = (p: any) => <Match on={p.s}>{{ A: (s: any) => <Comp s={s} />, B: (s: any) => (s.x, <Comp s={s} />) }}</Match>;
export function Nested(props: any) {
  const inner = () => {
    const { deep } = props.value; // expect
    return deep;
  };
  return <Text>{inner()}</Text>;
}
