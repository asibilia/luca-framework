import { loadThing } from "./valid-app/src/server/functions/thing"; // expect
export const View = () => <Text>{String(loadThing)}</Text>;
