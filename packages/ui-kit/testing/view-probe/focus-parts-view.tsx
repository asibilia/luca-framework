/**
 * A view for the `focusId` tests: each kit control and each `Heading`
 * level, every one named for the `focus({ id })` Command. The second
 * `SegmentedControl` has no checked radio and the second `Tabs` no active
 * tab, so the tests see where `focusId` lands then.
 */
import {
    Button,
    Disclosure,
    Field,
    Heading,
    Link,
    SegmentedControl,
    SubmitButton,
    Tabs,
    TextArea,
    TextInput,
} from '../../src/ui/index.ts'

export interface FocusPartsState {
    readonly note: string
}

export type FocusPartsMsg =
    | { readonly _tag: 'Saved' }
    | { readonly _tag: 'NoteTyped'; readonly value: string }

/** The size choices both focus views render. */
export const SIZES = [
    { value: 's', label: 'Small' },
    { value: 'm', label: 'Medium' },
    { value: 'l', label: 'Large' },
]

const SHAPES = [
    { value: 'round', label: 'Round' },
    { value: 'square', label: 'Square' },
]

const SECTIONS = [
    {
        id: 'overview',
        href: '?tab=overview',
        label: 'Overview',
        active: 'Inactive',
    },
    { id: 'details', href: '?tab=details', label: 'Details', active: 'Active' },
] as const

const LAYOUTS = [
    { id: 'list', href: '?layout=list', label: 'List', active: 'Inactive' },
    { id: 'grid', href: '?layout=grid', label: 'Grid', active: 'Inactive' },
] as const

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
            <Disclosure summary="More" focusId="more-details">
                Details
            </Disclosure>
            <SegmentedControl
                label="Size"
                name="size"
                value="m"
                options={SIZES}
                focusId="size-choice"
            />
            <SegmentedControl
                label="Shape"
                name="shape"
                value=""
                options={SHAPES}
                focusId="shape-choice"
            />
            <Link href="/help" focusId="help-link">
                Help
            </Link>
            <Tabs label="Sections" items={SECTIONS} focusId="section-tabs" />
            <Tabs label="Layouts" items={LAYOUTS} focusId="layout-tabs" />
        </section>
    )
}
