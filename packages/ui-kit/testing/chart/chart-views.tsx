/**
 * Views for the chart tests: a full chart composed from the `/ui/chart`
 * parts, and a bar chart whose marks come from a changing source.
 */
import {
    ChartAxis,
    ChartBars,
    ChartFrame,
    ChartLine,
    ChartRule,
} from '../../src/ui/chart/index.ts'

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
