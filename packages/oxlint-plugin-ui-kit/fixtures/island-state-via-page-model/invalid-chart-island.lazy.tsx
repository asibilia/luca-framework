import { createModel } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { init, update } from "./chart.model.ts";

export const [shared, sendShared] = createModel({ init, update }); // expect 2
export const filters = { current: "All" }; // expect
export function pick(): string { // expect
  return "All";
}
const helper = 1;
export { helper }; // expect
export * from "./chart.model.ts"; // expect

export type ChartProps = { readonly rows: readonly number[] };
export interface ChartState { readonly open: string }

export default function ChartIsland() {
  return <Card title={shared().title} />;
}
