import { DpsChart } from "./dps-chart-island.lazy.tsx"; // expect
import Editor from "../islands/code-editor-island.lazy"; // expect
import appSource from "../App.tsx?raw"; // expect
import { SNIPPETS } from "./snippets.lazy.ts"; // expect
import { DATA } from "./data.chunk.ts"; // expect
export { UpgradeExplorer } from "./upgrade-explorer-island.lazy.tsx"; // expect
export const used = [DpsChart, Editor, appSource, SNIPPETS, DATA];
