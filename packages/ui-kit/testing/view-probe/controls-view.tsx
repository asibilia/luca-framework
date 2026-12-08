/**
 * A view for the form-control tests: one of each kit form control
 * (`Select`, `SegmentedControl`, `Slider`, `NumberField`) inside the kit's
 * `FormFrame`, each sending a Message when it changes.
 */
import {
    FormFrame,
    NumberField,
    SegmentedControl,
    Select,
    Slider,
} from '../../src/ui/index.ts'

export interface ControlsState {
    readonly size: string
    readonly shape: string
    readonly power: number
    readonly level: number
}

export type ControlsMsg =
    | { readonly _tag: 'SizeChosen'; readonly value: string }
    | { readonly _tag: 'ShapeChosen'; readonly value: string }
    | { readonly _tag: 'PowerChanged'; readonly value: number }
    | { readonly _tag: 'LevelChanged'; readonly value: number }

export function ControlsView(props: {
    readonly state: ControlsState
    readonly send: (msg: ControlsMsg) => void
}) {
    return (
        <FormFrame action="/_server/save" onSubmit={() => {}}>
            <Select
                label="Size"
                name="size"
                value={props.state.size}
                options={[
                    { value: 'small', label: 'Small' },
                    { value: 'large', label: 'Large' },
                ]}
                onChange={(value) => props.send({ _tag: 'SizeChosen', value })}
            />
            <SegmentedControl
                label="Shape"
                name="shape"
                value={props.state.shape}
                options={[
                    { value: 'round', label: 'Round' },
                    { value: 'square', label: 'Square' },
                ]}
                onChange={(value) => props.send({ _tag: 'ShapeChosen', value })}
            />
            <Slider
                label="Power"
                name="power"
                value={props.state.power}
                min={0}
                max={10}
                step={2}
                onInput={(value) => props.send({ _tag: 'PowerChanged', value })}
            />
            <NumberField
                label="Level"
                name="level"
                value={props.state.level}
                min={1}
                max={80}
                step={5}
                onInput={(value) => props.send({ _tag: 'LevelChanged', value })}
            />
        </FormFrame>
    )
}
