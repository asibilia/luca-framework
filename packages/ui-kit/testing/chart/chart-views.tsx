/**
 * Views for the chart tests: a full chart composed from the `/ui/chart`
 * parts, a bar chart whose marks come from a changing source, and a chart
 * whose marks, ticks and line come straight from the `/logic` geometry.
 */
import {
    ChartAxis,
    ChartBars,
    ChartFrame,
    ChartLine,
    ChartRule,
    type ChartBarMark,
    type ChartLineMark,
    type ChartTick,
} from '../../src/ui/chart/index.ts'

/** A geometry chart's state: what a model selector would compute with `/logic`. */
export interface GeometryChartState {
    readonly rows: readonly {
        readonly id: string
        readonly fire: number
        readonly frost: number
    }[]
    readonly bars: readonly ChartBarMark[]
    readonly ticks: readonly ChartTick[]
    readonly lines: readonly ChartLineMark[]
}

export function GeometryChartView(props: {
    readonly state: GeometryChartState
    readonly send: (msg: never) => void
}) {
    return (
        <ChartFrame
            caption="Damage by school"
            description="Stacked fire and frost damage for each gear slot."
            width={200}
            height={100}
            columns={[
                { key: 'id', label: 'Slot' },
                { key: 'fire', label: 'Fire' },
                { key: 'frost', label: 'Frost' },
            ]}
            rows={props.state.rows}
            rowKey={(row: { readonly id: string }) => row.id}
        >
            <ChartAxis side="left" at={20} ticks={props.state.ticks} />
            <ChartBars marks={props.state.bars} />
            <ChartLine marks={props.state.lines} />
        </ChartFrame>
    )
}

export interface ChartState {
    readonly bars: readonly {
        readonly id: string
        readonly x: number
        readonly y: number
        readonly width: number
        readonly height: number
        readonly series: 's1' | 's12'
    }[]
}

export const ticks = [
    { id: 'tick-0', at: 90, label: '0' },
    { id: 'tick-50', at: 50, label: '50' },
]

export const initialBars: ChartState['bars'] = [
    { id: 'a:s1', x: 10, y: 40, width: 20, height: 50, series: 's1' },
    { id: 'b:s12', x: 40, y: 20, width: 20, height: 70, series: 's12' },
]

export function ChartView(props: {
    readonly state: ChartState
    readonly send: (msg: never) => void
}) {
    return (
        <ChartFrame
            caption="DPS by slot"
            description="Bars of damage per second for each gear slot."
            width={200}
            height={100}
            columns={[
                { key: 'id', label: 'Slot' },
                { key: 'height', label: 'DPS' },
            ]}
            rows={props.state.bars}
            rowKey={(row: { readonly id: string }) => row.id}
        >
            <ChartAxis side="left" at={0} ticks={ticks} />
            <ChartBars marks={props.state.bars} />
            <ChartLine
                marks={[{ id: 'line', d: 'M10 90L60 20', series: 's2' }]}
            />
            <ChartRule
                marks={[{ id: 'rule', x1: 0, y1: 50, x2: 200, y2: 50 }]}
            />
        </ChartFrame>
    )
}
