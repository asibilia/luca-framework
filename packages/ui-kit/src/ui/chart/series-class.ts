import type { ChartSeries } from '../../logic/chart-geometry.ts'

/**
 * A chart part's class: `base`, plus `ui-chart-<series>` when the part has
 * a series slot (`s1` to `s12`), which the series color tokens style.
 */
export const seriesClass = ({
    base,
    series,
}: {
    base: string
    series: ChartSeries | undefined
}): string => (series === undefined ? base : `${base} ui-chart-${series}`)
