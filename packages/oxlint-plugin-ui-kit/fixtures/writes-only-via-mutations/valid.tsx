import type { saveThing } from "./helpers.server.ts";
import { label } from "./plain.ts";
import { registry } from "./valid.mutations.ts";
export type Save = typeof saveThing;
export const handlers = {
  Save: (cmd: { input: string }, ctx: { mutate: (k: unknown, i: string) => void }) => ctx.mutate(registry.save, cmd.input),
};
export const View = () => <Text>{label}</Text>;
