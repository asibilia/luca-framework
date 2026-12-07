/** @jsxImportSource @solidjs/web */

import { createUniqueId, For, type Element as SolidElement } from 'solid-js'

import { DataTable } from '../components/lists.tsx'
import { byId } from '../list-keys.ts'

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

/** One bar, in viewBox units. */
export interface ChartBarMark {
    /** Stable id: the mark is kept (and updated in place) while its id stays. */
    readonly id: string
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
    readonly series: ChartSeries
}

/** One line: an SVG path `d` (from `linePath`), in viewBox units. */
export interface ChartLineMark {
    readonly id: string
    readonly d: string
    readonly series: ChartSeries
}

/** One straight rule (a target, a mean, a cap), in viewBox units. */
export interface ChartRuleMark {
    readonly id: string
    readonly x1: number
    readonly y1: number
    readonly x2: number
    readonly y2: number
    readonly series?: ChartSeries
}

/** One axis tick: its position along the axis, and its label. */
export interface ChartTick {
    readonly id: string
    readonly at: number
    readonly label: string
}

/** A column of the chart's data table: a row field and its header. */
export interface ChartColumn<Row> {
    readonly key: keyof Row & string
    readonly label: string
}

const seriesClass = (base: string, series: ChartSeries | undefined) =>
    series === undefined ? base : `${base} ui-chart-${series}`

const cellText = (value: unknown) =>
    typeof value === 'number' ? value.toLocaleString('en-US') : String(value)

/**
 * A chart: a `<figure>` named by its `<figcaption>`, an SVG sized by
 * `viewBox` (`0 0 width height`) with the caption as its name and
 * `description` as its description, and the same numbers as a `DataTable`
 * inside a `<details>`. Children are the chart's marks (`ChartAxis`,
 * `ChartBars`, `ChartLine`, `ChartRule`). Set `interactive` when the
 * chart holds a `ChartHandle`: the SVG is then a named `group`, not an
 * `img`, because an `img`'s children are hidden from the accessibility
 * tree and the handle's slider must stay visible to it.
 */
export function ChartFrame<Row extends object>(props: {
    readonly caption: string
    readonly description: string
    readonly width: number
    readonly height: number
    readonly columns: readonly ChartColumn<Row>[]
    readonly rows: readonly Row[]
    /** Stable id of a table row (e.g. `(row) => row.id`). */
    readonly rowKey: (row: Row) => string | number
    readonly dataLabel?: string
    /** The chart holds interactive marks (a `ChartHandle`). */
    readonly interactive?: boolean
    readonly children?: SolidElement
}): SolidElement {
    const captionId = createUniqueId()
    const descId = createUniqueId()
    return (
        <figure class="ui-chart">
            <figcaption id={captionId} class="ui-chart-caption">
                {props.caption}
            </figcaption>
            <svg
                class="ui-chart-svg"
                viewBox={`0 0 ${props.width} ${props.height}`}
                role={props.interactive === true ? 'group' : 'img'}
                aria-labelledby={captionId}
                aria-describedby={descId}
            >
                <desc id={descId}>{props.description}</desc>
                {props.children}
            </svg>
            <details class="ui-chart-data">
                <summary>{props.dataLabel ?? 'Show the data'}</summary>
                <DataTable
                    columns={props.columns.map((col) => ({
                        key: col.key,
                        label: col.label,
                        render: (row: Row) => cellText(row[col.key]),
                    }))}
                    rows={props.rows}
                    rowKey={props.rowKey}
                />
            </details>
        </figure>
    )
}

/**
 * An axis: tick marks and labels. `side` says where the labels sit; `at`
 * is the axis position across it (an x for `left`/`right`, a y for
 * `top`/`bottom`), and each tick's `at` is its position along it.
 */
export function ChartAxis(props: {
    readonly side: 'left' | 'right' | 'top' | 'bottom'
    readonly at: number
    readonly ticks: readonly ChartTick[]
}): SolidElement {
    const vertical = () => props.side === 'left' || props.side === 'right'
    const out = () => (props.side === 'left' || props.side === 'top' ? -1 : 1)
    const anchor = () => {
        if (!vertical()) return 'middle'
        return out() < 0 ? 'end' : 'start'
    }
    const baseline = () => {
        if (vertical()) return 'middle'
        return out() < 0 ? 'auto' : 'hanging'
    }
    return (
        <g class="ui-chart-axis">
            <For each={props.ticks} keyed={byId}>
                {(tick) => (
                    <g>
                        <line
                            x1={vertical() ? props.at : tick().at}
                            y1={vertical() ? tick().at : props.at}
                            x2={vertical() ? props.at + out() * 4 : tick().at}
                            y2={vertical() ? tick().at : props.at + out() * 4}
                        />
                        <text
                            x={vertical() ? props.at + out() * 6 : tick().at}
                            y={vertical() ? tick().at : props.at + out() * 8}
                            text-anchor={anchor()}
                            dominant-baseline={baseline()}
                        >
                            {tick().label}
                        </text>
                    </g>
                )}
            </For>
        </g>
    )
}

/** Bars, keyed by `id`: a data change updates each kept bar in place. */
export function ChartBars(props: {
    readonly marks: readonly ChartBarMark[]
}): SolidElement {
    return (
        <g class="ui-chart-bars">
            <For each={props.marks} keyed={byId}>
                {(mark) => (
                    <rect
                        class={seriesClass('ui-chart-bar', mark().series)}
                        x={mark().x}
                        y={mark().y}
                        width={mark().width}
                        height={mark().height}
                    />
                )}
            </For>
        </g>
    )
}

/** Lines (SVG paths), keyed by `id`. */
export function ChartLine(props: {
    readonly marks: readonly ChartLineMark[]
}): SolidElement {
    return (
        <g class="ui-chart-lines">
            <For each={props.marks} keyed={byId}>
                {(mark) => (
                    <path
                        class={seriesClass('ui-chart-line', mark().series)}
                        d={mark().d}
                    />
                )}
            </For>
        </g>
    )
}

/** Straight rules, keyed by `id`. */
export function ChartRule(props: {
    readonly marks: readonly ChartRuleMark[]
}): SolidElement {
    return (
        <g class="ui-chart-rules">
            <For each={props.marks} keyed={byId}>
                {(mark) => (
                    <line
                        class={seriesClass('ui-chart-rule', mark().series)}
                        x1={mark().x1}
                        y1={mark().y1}
                        x2={mark().x2}
                        y2={mark().y2}
                    />
                )}
            </For>
        </g>
    )
}
