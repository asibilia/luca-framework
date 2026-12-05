export const A = (p: any) => <For each={p.rows}>{(r: any) => <Text>{r.name}</Text>}</For>; // expect
export const B = (p: any) => <For each={p.rows} keyed={true}>{(r: any) => <Text>{r.name}</Text>}</For>; // expect
export const C = (p: any) => <For each={p.rows} keyed>{(r: any) => <Text>{r.name}</Text>}</For>; // expect
export const D = (p: any) => <For each={p.rows} keyed={false}>{(r: any) => <Text>{r.name}</Text>}</For>; // expect
