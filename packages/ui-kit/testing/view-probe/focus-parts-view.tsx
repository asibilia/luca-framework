/**
 * A view for the `focusId` tests: each kit control and each `Heading`
 * level, every one named for the `focus({ id })` Command.
 */
import {
    Button,
    Field,
    Heading,
    SubmitButton,
    TextArea,
    TextInput,
} from '../../src/ui/index.ts'

export interface FocusPartsState {
    readonly note: string
}

export type FocusPartsMsg =
    | { readonly _tag: 'Saved' }
    | { readonly _tag: 'NoteTyped'; readonly value: string }

export function FocusPartsView(props: {
    readonly state: FocusPartsState
    readonly send: (msg: FocusPartsMsg) => void
}) {
    return (
        <section>
            <Heading level={1} focusId="top-heading">
                Plans
            </Heading>
            <Heading level={2} focusId="gear-heading">
                Gear
            </Heading>
            <Heading level={3} focusId="stats-heading">
                Stats
            </Heading>
            <Button
                focusId="save-button"
                onClick={() => props.send({ _tag: 'Saved' })}
            >
                Save
            </Button>
            <TextArea
                label="Note"
                value={props.state.note}
                focusId="note-field"
                onInput={(value) => props.send({ _tag: 'NoteTyped', value })}
            />
            <Field label="Name" for="name-input">
                <TextInput id="name-input" name="name" focusId="name-field" />
            </Field>
            <SubmitButton focusId="send-button">Send</SubmitButton>
        </section>
    )
}
