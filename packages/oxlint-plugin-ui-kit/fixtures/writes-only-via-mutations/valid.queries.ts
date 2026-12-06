import { createQueryRegistry } from "@alecsibilia/ui-kit/view";
import { loadThing } from "./inline-server";
export const queries = createQueryRegistry({ id: "things", queries: { thing: loadThing } });
