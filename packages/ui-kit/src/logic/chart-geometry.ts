// Pure, numbers-only chart geometry for model selectors. Every mark has a
// stable `id`, and every number that reaches markup is rounded (and labels
// formatted with a fixed locale), so server and browser render identically.

export type Point = { readonly x: number; readonly y: number }

export type LinearScale = (value: number) => number

export type BandScale = {
    readonly bandwidth: number
    readonly start: (id: string) => number | undefined
}

export type Tick = {
    readonly id: string
    readonly at: number
    readonly label: string
}

export type StackMark<S extends string = string> = {
    readonly id: string
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
    readonly series: S
}

export type StackRow<S extends string = string> = {
    readonly id: string
    readonly values: Partial<Readonly<Record<S, number>>>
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
 * About `count` evenly spaced round ticks inside `domain`, each with a
 * stable id and a label formatted in a fixed locale.
 */
export function niceTicks({
    domain,
    count = 5,
}: {
    domain: readonly [number, number]
    count?: number
}): readonly Tick[] {
    const lo = Math.min(domain[0], domain[1])
    const hi = Math.max(domain[0], domain[1])
    const span = hi - lo
    if (!Number.isFinite(span)) return []
    if (span === 0) return [tickAt({ at: lo, decimals: 0 })]
    const step = niceStep({ span, count })
    const decimals = Math.max(0, -Math.floor(Math.log10(step)))
    const first = Math.ceil(lo / step)
    const last = Math.floor(hi / step)
    const ticks: Tick[] = []
    for (let index = first; index <= last; index += 1) {
        const at = roundTo({ value: index * step, precision: decimals })
        ticks.push(tickAt({ at, decimals }))
    }
    return ticks
}

function tickAt({ at, decimals }: { at: number; decimals: number }): Tick {
    const label = new Intl.NumberFormat(LABEL_LOCALE, {
        maximumFractionDigits: decimals,
    }).format(at)
    return { id: `tick-${at}`, at, label }
}

/**
 * Stacked bars: one mark per row and series, stacked in `series` order from
 * zero. Rows missing from the band scale are skipped. Ids are
 * `<row id>:<series>`, so the same input always gives the same ids.
 */
export function stackMarks<const S extends string>({
    rows,
    series,
    x,
    y,
    precision = DEFAULT_PRECISION,
}: {
    rows: readonly StackRow<S>[]
    series: readonly S[]
    x: BandScale
    y: LinearScale
    precision?: number
}): readonly StackMark<S>[] {
    return rows.flatMap((row) => {
        const start = x.start(row.id)
        if (start === undefined) return []
        let base = 0
        return series.map((name) => {
            const value = row.values[name] ?? 0
            const y0 = y(base)
            const y1 = y(base + value)
            base += value
            return {
                id: `${row.id}:${name}`,
                x: start,
                y: roundTo({ value: Math.min(y0, y1), precision }),
                width: x.bandwidth,
                height: roundTo({ value: Math.abs(y1 - y0), precision }),
                series: name,
            }
        })
    })
}

/** An SVG path `d` string through `points`, rounded to `precision`. */
export function linePath({
    points,
    precision = DEFAULT_PRECISION,
}: {
    points: readonly Point[]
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
    center: Point
    radius: number
    angle: number
    precision?: number
}): Point {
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
    points: readonly Point[]
    precision?: number
}): string {
    if (points.length === 0) return ''
    return `${linePath({ points, precision })}Z`
}
