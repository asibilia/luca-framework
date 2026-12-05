import { loadThing } from "./inline-server"; // expect
export const reload = () => import("./helpers.server.ts"); // expect
export const View = () => <Text>{String(loadThing)}</Text>;
