import { saveThing } from "./helpers.server.ts"; // expect
import { loadThing } from "./inline-server.ts"; // expect
import { perform } from "@alecsibilia/ui-kit/view"; // expect
export const handlers = {
  Save: (cmd: { input: string }, ctx: any) => ctx.perform(() => saveThing(cmd.input), ctx.send), // expect
  Load: (_cmd: unknown, { perform: run }: any) => run(loadThing), // expect
  Raw: (_cmd: unknown, ctx: any) => ctx["perform"](perform), // expect
};
