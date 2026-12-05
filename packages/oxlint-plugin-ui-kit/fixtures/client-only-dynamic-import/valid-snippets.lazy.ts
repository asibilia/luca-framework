// A lazy module (the `.lazy` suffix): already its own chunk,
// so it may read `?raw` source statically.
import appSource from "../App.tsx?raw";
export const SNIPPETS = [appSource];
