// A registry by folder (`src/queries/`): it may import server functions.
import { createQueryRegistry } from "@alecsibilia/ui-kit/logic";
import { loadThing } from "../server/functions/thing";
export const queries = createQueryRegistry({ id: "things", queries: { thing: loadThing } });
