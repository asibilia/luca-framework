import { HashMap } from "effect";
const LABELS = new Map([["a", "A"], ["b", "B"]]);
const LOOKUP = new Map<string, number>([["x", 1]]);
for (const [k, v] of [["y", 2]] as const) LOOKUP.set(k, v);
export const label = (k: string) => LABELS.get(k);
export const add = (m: HashMap.HashMap<string, number>) => HashMap.set(m, "a", 1);
export const handle = () => {
  const local = new Map<string, number>();
  local.set("a", 1);
  const obj = { n: 0 };
  obj.n += 1;
  return [local, obj];
};
declare let injected: number;
