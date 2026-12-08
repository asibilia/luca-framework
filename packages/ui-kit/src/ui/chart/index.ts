/**
 * `@alecsibilia/ui-kit/ui/chart`: SVG chart parts, in their own subpath so
 * pages without charts never carry them. Marks come from the `/logic`
 * chart geometry (or any selector), keyed by `id`, colored by the series
 * tokens `--ui-chart-1` to `--ui-chart-12`, and set only with SVG
 * attributes. Their shapes are `/logic`'s plain data types (re-exported
 * here), so `stackMarks` output feeds `ChartBars` and `niceTicks` output
 * feeds `ChartAxis` as-is. `ChartHandle` is a draggable point (an ARIA
 * slider), for island code only.
 */
export {
    ChartFrame,
    ChartAxis,
    ChartBars,
    ChartLine,
    ChartRule,
    type ChartColumn,
} from './chart.tsx'
export type {
    ChartBarMark,
    ChartLineMark,
    ChartPoint,
    ChartRuleMark,
    ChartSeries,
    ChartTick,
} from '../../logic/chart-geometry.ts'
export { ChartHandle } from './chart-handle.tsx'
