import type { DpsChartProps } from "./dps-chart-island.lazy.tsx";
import { createModel } from "@alecsibilia/ui-kit/view";
export const load = () => import("./dps-chart-island.lazy.tsx");
export const loadSource = () => import("../App.tsx?raw");
export const loadSnippets = () => import("./snippets.lazy.ts");
export const loadData = () => import("./data.chunk.ts");
export type P = DpsChartProps;
export const m = createModel;
