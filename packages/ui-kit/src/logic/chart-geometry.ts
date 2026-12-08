// Pure, numbers-only chart geometry for model selectors. Every mark has a
// stable `id`, and every number that reaches markup is rounded (and labels
// formatted with a fixed locale), so server and browser render identically.
// The mark, tick and point shapes are the `/ui/chart` parts' props: a
// selector's output goes straight into `ChartBars`, `ChartAxis` and the rest.

/** A series color slot, styled by the token `--ui-chart-<n>`. */
export type ChartSeries =
    | 's1'
    | 's2'
    | 's3'
    | 's4'
    | 's5'
    | 's6'
    | 's7'
    | 's8'
    | 's9'
    | 's10'
    | 's11'
    | 's12'

/** A point in a chart's viewBox units. */
export interface ChartPoint {
    readonly x: number
    readonly y: number
}

/** One bar, in viewBox units (`ChartBars`). */
export interface ChartBarMark {
    /** Stable id: the mark is kept (and updated in place) while its id stays. */
    readonly id: string
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
    readonly series: ChartSeries
}

/** One line: an SVG path `d` (from `linePath`), in viewBox units (`ChartLine`). */
export interface ChartLineMark {
    readonly id: string
    readonly d: string
    readonly series: ChartSeries
}

/** One straight rule (a target, a mean, a cap), in viewBox units (`ChartRule`). */
export interface ChartRuleMark {
    readonly id: string
    readonly x1: number
    readonly y1: number
    readonly x2: number
    readonly y2: number
    readonly series?: ChartSeries
}

/** One axis tick (`ChartAxis`): its position along the axis in viewBox units, and its label. */
export interface ChartTick {
    readonly id: string
    readonly at: number
    readonly label: string
}

/** A tick from `niceTicks`: also the domain value it marks. */
export interface NiceTick extends ChartTick {
    readonly value: number
}

export type LinearScale = (value: number) => number

export type BandScale = {
    readonly bandwidth: number
    readonly start: (id: string) => number | undefined
}

/** One row of `stackMarks`: a band id and its value per data key. */
export type StackRow<K extends string = string> = {
    readonly id: string
    readonly values: Partial<Readonly<Record<K, number>>>
}

/** A data series of `stackMarks`: its row value key and its color slot. */
export interface StackSeries<K extends string = string> {
    readonly key: K
    readonly slot: ChartSeries
}

const DEFAULT_PRECISION = 2
const LABEL_LOCALE = 'en-US'

function roundTo({
    value,
    precision,
}: {
    value: number
    precision: number
}): number {
    const factor = 10 ** precision
    const rounded = Math.round(value * factor) / factor
    return rounded === 0 ? 0 : rounded
}

/** Maps a number in `domain` linearly onto `range`. */
export function linearScale({
    domain,
    range,
}: {
    domain: readonly [number, number]
    range: readonly [number, number]
}): LinearScale {
    const [d0, d1] = domain
    const [r0, r1] = range
    const span = d1 - d0
    if (span === 0) return () => (r0 + r1) / 2
    return (value) => r0 + ((value - d0) / span) * (r1 - r0)
}

/**
 * Splits `range` into one equal band per id in `domain`. `padding` is the
 * share of each band's step left empty (0 to 1), half on each side.
 */
export function bandScale({
    domain,
    range,
    padding = 0.2,
    precision = DEFAULT_PRECISION,
}: {
    domain: readonly string[]
    range: readonly [number, number]
    padding?: number
    precision?: number
}): BandScale {
    const [r0, r1] = range
    const step = domain.length === 0 ? 0 : (r1 - r0) / domain.length
    const indexOf = new Map(domain.map((id, index) => [id, index]))
    return {
        bandwidth: roundTo({ value: step * (1 - padding), precision }),
        start: (id) => {
            const index = indexOf.get(id)
            if (index === undefined) return undefined
            const value = r0 + index * step + (step * padding) / 2
            return roundTo({ value, precision })
        },
    }
}

function niceStep({ span, count }: { span: number; count: number }): number {
    const raw = span / Math.max(1, count)
    const magnitude = 10 ** Math.floor(Math.log10(raw))
    const nice = [1, 2, 5, 10].find((m) => m * magnitude >= raw) ?? 10
    return nice * magnitude
}

/**
 * About `count` evenly spaced round ticks inside `domain`, ready for
 * `ChartAxis`: each tick's `at` is its position, `scale(value)` in viewBox
 * units (the same scale the marks use), `value` is the domain value it
 * marks, and its id and label (formatted in a fixed locale) come from the
 * value.
 */
export function niceTicks({
    domain,
    scale,
    count = 5,
    precision = DEFAULT_PRECISION,
}: {
    domain: readonly [number, number]
    scale: LinearScale
    count?: number
    precision?: number
}): readonly NiceTick[] {
    const lo = Math.min(domain[0], domain[1])
    const hi = Math.max(domain[0], domain[1])
    const span = hi - lo
    if (!Number.isFinite(span)) return []
    const tick = ({ value, decimals }: { value: number; decimals: number }) =>
        tickAt({
            value,
            at: roundTo({ value: scale(value), precision }),
            decimals,
        })
    if (span === 0) return [tick({ value: lo, decimals: 0 })]
    const step = niceStep({ span, count })
    const decimals = Math.max(0, -Math.floor(Math.log10(step)))
    const first = Math.ceil(lo / step)
    const last = Math.floor(hi / step)
    const ticks: NiceTick[] = []
    for (let index = first; index <= last; index += 1) {
        const value = roundTo({ value: index * step, precision: decimals })
        ticks.push(tick({ value, decimals }))
    }
    return ticks
}

function tickAt({
    value,
    at,
    decimals,
}: {
    value: number
    at: number
    decimals: number
}): NiceTick {
    const label = new Intl.NumberFormat(LABEL_LOCALE, {
        maximumFractionDigits: decimals,
    }).format(value)
    return { id: `tick-${value}`, at, value, label }
}

/**
 * Stacked bars for `ChartBars`: one mark per row and series, stacked in
 * `series` order from zero. Each series names a row value `key` and the
 * color `slot` its marks take, so data keys stay the app's own names
 * (`{ key: 'fire', slot: 's1' }`). Rows missing from the band scale are
 * skipped. Ids are `<row id>:<key>`, so the same input always gives the
 * same ids.
 */
export function stackMarks<const K extends string>({
    rows,
    series,
    x,
    y,
    precision = DEFAULT_PRECISION,
}: {
    rows: readonly StackRow<K>[]
    series: readonly StackSeries<K>[]
    x: BandScale
    y: LinearScale
    precision?: number
}): readonly ChartBarMark[] {
    return rows.flatMap((row) => {
        const start = x.start(row.id)
        if (start === undefined) return []
        let base = 0
        return series.map(({ key, slot }) => {
            const value = row.values[key] ?? 0
            const y0 = y(base)
            const y1 = y(base + value)
            base += value
            return {
                id: `${row.id}:${key}`,
                x: start,
                y: roundTo({ value: Math.min(y0, y1), precision }),
                width: x.bandwidth,
                height: roundTo({ value: Math.abs(y1 - y0), precision }),
                series: slot,
            }
        })
    })
}

/** An SVG path `d` string through `points`, rounded to `precision`. */
export function linePath({
    points,
    precision = DEFAULT_PRECISION,
}: {
    points: readonly ChartPoint[]
    precision?: number
}): string {
    return points
        .map((point, index) => {
            const x = roundTo({ value: point.x, precision })
            const y = roundTo({ value: point.y, precision })
            return `${index === 0 ? 'M' : 'L'}${x} ${y}`
        })
        .join('')
}

/**
 * The point at `radius` from `center`, at `angle` radians measured
 * clockwise from straight up (a radar's first axis points up).
 */
export function polarPoint({
    center,
    radius,
    angle,
    precision = DEFAULT_PRECISION,
}: {
    center: ChartPoint
    radius: number
    angle: number
    precision?: number
}): ChartPoint {
    return {
        x: roundTo({ value: center.x + radius * Math.sin(angle), precision }),
        y: roundTo({ value: center.y - radius * Math.cos(angle), precision }),
    }
}

/** A closed SVG path `d` string through `points` (a radar's polygon). */
export function polygonPath({
    points,
    precision = DEFAULT_PRECISION,
}: {
    points: readonly ChartPoint[]
    precision?: number
}): string {
    if (points.length === 0) return ''
    return `${linePath({ points, precision })}Z`
}
