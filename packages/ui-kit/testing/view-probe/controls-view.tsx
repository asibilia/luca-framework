/**
 * A view for the form-control tests: one of each kit form control
 * (`Select`, `SegmentedControl` with an aside option, `Slider`, `NumberField`, `ChoiceTiles`) inside the kit's
 * `FormFrame`, each sending a Message when it changes.
 */
import {
    ChoiceTiles,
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
    readonly look: string
}

export type ControlsMsg =
    | { readonly _tag: 'SizeChosen'; readonly value: string }
    | { readonly _tag: 'ShapeChosen'; readonly value: string }
    | { readonly _tag: 'PowerChanged'; readonly value: number }
    | { readonly _tag: 'LevelChanged'; readonly value: number }
    | { readonly _tag: 'LookChosen'; readonly value: string }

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
                asideOptions={[{ value: 'none', label: 'No shape' }]}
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
            <ChoiceTiles
                label="Look"
                name="look"
                value={props.state.look}
                options={[
                    { value: 'ember', label: 'Ember', description: 'Warm' },
                    { value: 'frost', label: 'Frost', description: 'Cold' },
                ]}
                media={(option) => <b>{option.label[0]}</b>}
                onChange={(value) => props.send({ _tag: 'LookChosen', value })}
            />
        </FormFrame>
    )
}
