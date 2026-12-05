import { statusLabel, type Row } from "./x.model.ts";

export const V = (p: any) => (
  <Stack>
    <Match on={p.state}>{{ A: (s: any) => <Comp s={s} />, B: () => null }}</Match>
    <Button disabled={p.saveDisabled} onClick={() => p.send({ _tag: "Saved" })}>Save</Button>
    <For each={p.rows} keyed={(r: any) => r.id}>{(r: any) => <Text>{r().name}</Text>}</For>
    <Text>{p.count + 1}</Text>
    <Text>{`v${p.version} · ${statusLabel(p.state)}`}</Text>
  </Stack>
);
// Type positions are not decisions.
type Pick2<T> = T extends string ? "s" : "o";
type Keys = { [K in keyof Row]: typeof statusLabel };
export function Panel(props: { readonly n: number }) {
  const label = () => statusLabel(props.n);
  const total = props.n + 1;
  return <Text>{label()}{total}</Text>;
}
export type { Pick2, Keys };
