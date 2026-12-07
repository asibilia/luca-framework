/**
 * `@alecsibilia/ui-kit/ui/chart`: SVG chart parts, in their own subpath so
 * pages without charts never carry them. Marks come from the `/logic`
 * chart geometry (or any selector), keyed by `id`, colored by the series
 * tokens `--ui-chart-1` to `--ui-chart-12`, and set only with SVG
 * attributes. `ChartHandle` is a draggable point (an ARIA slider), for
 * island code only.
 */
export {
    ChartFrame,
    ChartAxis,
    ChartBars,
    ChartLine,
    ChartRule,
    type ChartSeries,
    type ChartBarMark,
    type ChartLineMark,
    type ChartRuleMark,
    type ChartTick,
    type ChartColumn,
} from './chart.tsx'
export { ChartHandle, type ChartPoint } from './chart-handle.tsx'
