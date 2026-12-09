import {
    bandScale,
    linearScale,
    niceTicks,
    stackMarks,
    type ChartBarMark,
    type ChartSeries,
    type ChartTick,
} from '@alecsibilia/ui-kit/logic'

/** One bar of a DPS bar chart: its stable id, its axis label and its value. */
export interface DpsBar {
    readonly id: string
    readonly label: string
    readonly dps: number
}

/**
 * A DPS bar chart's geometry, in viewBox units, ready for the `/ui/chart`
 * parts: `ChartFrame` (`width`, `height`), a left `ChartAxis` for the
 * values, a bottom `ChartAxis` with one label per bar, and `ChartBars`.
 */
export interface DpsBarChart {
    readonly width: number
    readonly height: number
    readonly valueAxisAt: number
    readonly valueTicks: readonly ChartTick[]
    readonly barAxisAt: number
    readonly barTicks: readonly ChartTick[]
    readonly bars: readonly ChartBarMark[]
}

const WIDTH = 480
const HEIGHT = 200
const LEFT = 40
const RIGHT = 8
const TOP = 8
const BOTTOM = 24

const round = (value: number) => Math.round(value * 100) / 100

/** The smallest round number (1, 2 or 5 times a power of ten) at or above `value`. */
function niceCeiling(value: number): number {
    if (value <= 0) return 1
    const magnitude = 10 ** Math.floor(Math.log10(value))
    const nice = [1, 2, 5, 10].find((m) => m * magnitude >= value) ?? 10
    return nice * magnitude
}

/**
 * One bar per entry of `bars`, in their order and in one color `series`,
 * over a value axis from 0 to a round number at or above the largest
 * value. Computed with the kit's `/logic` chart geometry, so the same
 * bars give the same markup on the server and in the browser.
 */
export function dpsBarChart({
    bars,
    series,
}: {
    bars: readonly DpsBar[]
    series: ChartSeries
}): DpsBarChart {
    const x = bandScale({
        domain: bars.map((bar) => bar.id),
        range: [LEFT, WIDTH - RIGHT],
    })
    const top = niceCeiling(Math.max(0, ...bars.map((bar) => bar.dps)))
    const y = linearScale({ domain: [0, top], range: [HEIGHT - BOTTOM, TOP] })
    return {
        width: WIDTH,
        height: HEIGHT,
        valueAxisAt: LEFT,
        valueTicks: niceTicks({ domain: [0, top], scale: y, count: 4 }),
        barAxisAt: HEIGHT - BOTTOM,
        barTicks: bars.flatMap((bar) => {
            const start = x.start(bar.id)
            if (start === undefined) return []
            const at = round(start + x.bandwidth / 2)
            return [{ id: bar.id, at, label: bar.label }]
        }),
        bars: stackMarks({
            rows: bars.map((bar) => ({
                id: bar.id,
                values: { dps: bar.dps },
            })),
            series: [{ key: 'dps', slot: series }],
            x,
            y,
        }),
    }
}
