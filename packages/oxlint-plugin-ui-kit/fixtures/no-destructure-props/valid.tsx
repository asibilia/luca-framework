export function Panel(props: any) {
  const value = props.a;
  const [state, send] = createModel({ init: 0, update: (m: number) => m });
  const { GEAR_SLOTS } = CATALOG;
  const pair = ({ x, y }: { x: number; y: number }) => x + y;
  return <Text onClick={() => send(state())}>{props.x}{value}{GEAR_SLOTS}{pair({ x: 1, y: 2 })}</Text>;
}
export const Item = (props: any) => <Comp reason={props.reason} />;
export function sum({ a, b }: { a: number; b: number }) { return a + b; }
const { width, height } = SIZES;
export const V = (p: any) => <Match on={p.s}>{{ A: (s: any) => <Comp detail={s.detail} />, B: () => null }}</Match>;
