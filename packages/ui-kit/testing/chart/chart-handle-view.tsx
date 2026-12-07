/**
 * A view for the ChartHandle tests: a chart with one draggable handle named
 * "Strength", wired to Messages. The drop reports viewBox coordinates.
 */
import { ChartFrame, ChartHandle } from '../../src/ui/chart/index.ts'

export interface HandleState {
    readonly x: number
    readonly y: number
}

export type HandleMsg =
    | { readonly _tag: 'HandleStarted' }
    | { readonly _tag: 'HandleDropped'; readonly x: number; readonly y: number }
    | { readonly _tag: 'HandleCancelled' }
    | { readonly _tag: 'HandleStepped'; readonly by: number }

export function HandleView(props: {
    readonly state: HandleState
    readonly send: (msg: HandleMsg) => void
}) {
    return (
        <ChartFrame
            caption="Role radar"
            description="Strength of each role."
            width={200}
            height={100}
            columns={[{ key: 'id', label: 'Role' }]}
            rows={[{ id: 'strength' }]}
            rowKey={(row: { readonly id: string }) => row.id}
            interactive
        >
            <ChartHandle
                id="strength"
                label="Strength"
                x={props.state.x}
                y={props.state.y}
                value={40}
                min={0}
                max={100}
                step={5}
                valueText="40 percent"
                onStart={() => props.send({ _tag: 'HandleStarted' })}
                onDrop={(at: { x: number; y: number }) =>
                    props.send({ _tag: 'HandleDropped', x: at.x, y: at.y })
                }
                onCancel={() => props.send({ _tag: 'HandleCancelled' })}
                onStep={(by: number) =>
                    props.send({ _tag: 'HandleStepped', by })
                }
            />
        </ChartFrame>
    )
}
