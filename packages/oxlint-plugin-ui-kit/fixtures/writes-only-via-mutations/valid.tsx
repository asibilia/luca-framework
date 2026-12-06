import type { saveThing } from "./helpers.server.ts";
import { label } from "./plain.ts";
import { registry } from "./valid.mutations.ts";
export type Save = typeof saveThing;
export const handlers = {
  Save: (cmd: { input: string }, ctx: { mutate: (args: { mutation: unknown; input: string }) => void }) => ctx.mutate({ mutation: registry.save, input: cmd.input }),
};
export const View = () => <Text>{label}</Text>;
