/**
 * A view for the `focus` Command's view probe: kit parts named with
 * `focusId`, and a real model whose `update` returns `focus({ id })`. The
 * late field sits behind a `<Show>` that the same update reveals, so focus
 * has to wait for Solid's commit to find it. The `SegmentedControl`'s
 * `focusId` names its checked radio.
 */
import { Show } from 'solid-js'

import { focus, type FocusCommand } from '../../src/logic/index.ts'
import {
    Button,
    Field,
    Heading,
    SegmentedControl,
    TextInput,
} from '../../src/ui/index.ts'
import { createModel } from '../../src/view/model.ts'

interface FocusModel {
    readonly revealed: boolean
}

type FocusMsg =
    | { readonly _tag: 'NameAsked' }
    | { readonly _tag: 'TopAsked' }
    | { readonly _tag: 'LateAsked' }
    | { readonly _tag: 'MissingAsked' }
    | { readonly _tag: 'SizeAsked' }

const INIT: FocusModel = { revealed: false }

const ASKED: Record<FocusMsg['_tag'], string> = {
    NameAsked: 'name-field',
    TopAsked: 'top-heading',
    LateAsked: 'late-field',
    MissingAsked: 'missing-part',
    SizeAsked: 'size-choice',
}

const SIZES = [
    { value: 's', label: 'Small' },
    { value: 'm', label: 'Medium' },
    { value: 'l', label: 'Large' },
]

function update(
    model: FocusModel,
    msg: FocusMsg
): readonly [FocusModel, readonly FocusCommand[]] {
    const next = msg._tag === 'LateAsked' ? { revealed: true } : model
    return [next, [focus({ id: ASKED[msg._tag] })]]
}

export function FocusCommandView(_props: {
    readonly state: Record<string, never>
    readonly send: (msg: never) => void
}) {
    const [model, send] = createModel({ init: INIT, update })
    return (
        <section>
            <Heading level={1} focusId="top-heading">
                Plans
            </Heading>
            <Field label="Name" for="name-input">
                <TextInput id="name-input" name="name" focusId="name-field" />
            </Field>
            <Show when={model().revealed}>
                <Field label="Late" for="late-input">
                    <TextInput
                        id="late-input"
                        name="late"
                        focusId="late-field"
                    />
                </Field>
            </Show>
            <SegmentedControl
                label="Size"
                name="size"
                value="m"
                options={SIZES}
                focusId="size-choice"
            />
            <Button onClick={() => send({ _tag: 'NameAsked' })}>
                Edit name
            </Button>
            <Button onClick={() => send({ _tag: 'TopAsked' })}>
                Back to top
            </Button>
            <Button onClick={() => send({ _tag: 'LateAsked' })}>
                Add late field
            </Button>
            <Button onClick={() => send({ _tag: 'MissingAsked' })}>
                Focus nothing
            </Button>
            <Button onClick={() => send({ _tag: 'SizeAsked' })}>
                Pick size
            </Button>
        </section>
    )
}
