// Each line marked `// expect [n]` must report n (default 1) diagnostics.
export const A = (p: any) => <Badge tone={p.ok ? "success" : "danger"}>x</Badge>; // expect
export const B = (p: any) => <Stack>{p.show && <Text>x</Text>}</Stack>; // expect
export const C = (p: any) => <Text>{p.label || "none"}</Text>; // expect
export const D = (p: any) => <StatTile label="x" value={p.value ?? 0} />; // expect
export const E = (p: any) => <Stack>{matchTag(p.s, { A: () => "a" })}</Stack>; // expect
export const E2 = (p: any) => <Stack>{Kit.matchTag(p.s, { A: () => "a" })}</Stack>; // expect
export const F = (p: any) => <Button onClick={() => { p.send(1); }}>x</Button>; // expect
export const G = (p: any) => <Button onClick={function () { return p.send(1); }}>x</Button>; // expect
export const H = (p: any) => <Dialog open={p.modal === "Open"} />; // expect
export const I = (p: any) => <Button disabled={p.step._tag !== "Review"}>x</Button>; // expect
export const J = (p: any) => <Button disabled={p.a == p.b}>x</Button>; // expect
export const K = (p: any) => <Button disabled={!p.canSave}>x</Button>; // expect
export const L = (p: any) => <DataTable columns={[{ render: (r: any) => <Text>{String(!r.done)}</Text> }]} />; // expect
export const M = (p: any) => <DataTable columns={[{ render: (r: any) => <Badge tone={r.a ? "x" : "y"}>{r.b}</Badge> }]} />; // expect
export const N = (p: any) => <Text>{p.a && p.b ? "x" : "y"}</Text>; // expect 2
// Round 3 bypasses: relational ops, typeof, instanceof, in, ?., template literals.
export const O = (p: any) => <Text>{p.n > 3}</Text>; // expect
export const O2 = (p: any) => <Button disabled={p.n <= 0}>x</Button>; // expect
export const P = (p: any) => <Text>{`${p.n >= 3 ? "many" : "few"} items`}</Text>; // expect 2
export const Q = (p: any) => <Text>{typeof p.value}</Text>; // expect
export const R = (p: any) => <Text>{p.user?.name}</Text>; // expect
export const S = (p: any) => <Text>{String(p.err instanceof Error)}</Text>; // expect
export const T = (p: any) => <Text>{String("id" in p.row)}</Text>; // expect
// Logic in a component body, then shown in JSX.
export function Panel(props: any) {
  const label = props.n > 3 ? "a" : "b"; // expect 2
  return <Text>{label}</Text>;
}
// A local no-arg accessor holding the decision, called in JSX.
export function Panel2(props: any) {
  const label = () => (props.n < 3 ? "few" : "many"); // expect 2
  return <Text>{label()}</Text>;
}
// Module-level helpers in a view file are views too.
const outside = (p: any) => (p.a ? p.b : p.d); // expect
export const U = (p: any) => <Text>{outside(p)}</Text>;
