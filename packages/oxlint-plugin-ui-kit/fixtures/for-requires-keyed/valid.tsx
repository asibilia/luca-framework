const byId = (r: { id: string }) => r.id;
export const A = (p: any) => <For each={p.rows} keyed={(r: any) => r.id}>{(r: any) => <Text>{r().name}</Text>}</For>;
export const B = (p: any) => <For each={p.rows} keyed={byId}>{(r: any) => <Text>{r().name}</Text>}</For>;
export const C = (p: any) => <Format each={p.rows} />;
