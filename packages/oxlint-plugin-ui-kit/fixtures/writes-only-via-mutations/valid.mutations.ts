import { createMutationRegistry } from "@alecsibilia/ui-kit/view";
import { saveThing } from "./helpers.server.ts";
import { loadThing } from "./inline-server.ts";
export const registry = createMutationRegistry({ id: "things", mutations: { save: { run: saveThing, invalidates: [loadThing] } } });
