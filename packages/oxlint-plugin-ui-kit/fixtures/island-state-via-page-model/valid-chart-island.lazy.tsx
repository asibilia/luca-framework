import { createModel, usePageModel } from "@alecsibilia/ui-kit/view";
import { Card } from "@alecsibilia/ui-kit/ui";
import { chartPage, init, update } from "./chart.model.ts";

export type ChartIslandProps = { readonly rows: readonly number[] };
export interface ChartIslandState { readonly open: string }

export default function ChartIsland(props: ChartIslandProps) {
  const [page] = usePageModel(chartPage);
  const [local] = createModel({ init, update });
  return <Card title={`${page().title} ${local().label} ${props.rows.length}`} />;
}
