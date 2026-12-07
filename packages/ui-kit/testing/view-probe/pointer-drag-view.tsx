/**
 * A small view for the PointerDrag tests: one drag part labelled "Weight",
 * with an exact-value input labelled "Weight value", wired to Messages.
 */
import { PointerDrag } from '../../src/ui/index.ts'

export interface DragState {
    readonly value: number
}

export type DragMsg =
    | { readonly _tag: 'DragStarted' }
    | { readonly _tag: 'DragDropped' }
    | { readonly _tag: 'DragCancelled' }
    | { readonly _tag: 'DragStepped'; readonly by: number }
    | { readonly _tag: 'ValueTyped'; readonly value: number }

export function DragView(props: {
    readonly state: DragState
    readonly send: (msg: DragMsg) => void
}) {
    return (
        <PointerDrag
            label="Weight"
            valueLabel="Weight value"
            value={props.state.value}
            min={0}
            max={100}
            step={5}
            onStart={() => props.send({ _tag: 'DragStarted' })}
            onDrop={() => props.send({ _tag: 'DragDropped' })}
            onCancel={() => props.send({ _tag: 'DragCancelled' })}
            onStep={(by) => props.send({ _tag: 'DragStepped', by })}
            onValue={(value) => props.send({ _tag: 'ValueTyped', value })}
        />
    )
}
