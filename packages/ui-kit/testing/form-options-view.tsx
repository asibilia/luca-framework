import type { FormStatus } from '../src/logic/form-state.ts'
import { ok } from '../src/logic/result.ts'
import { StickyBottomBar } from '../src/ui/index.ts'
import {
    createMutationRegistry,
    Form,
    FormChoiceTiles,
    FormCodeField,
    FormField,
    FormSegmentedControl,
    FormSubmit,
    FormTextArea,
} from '../src/view/index.ts'

/** A server function stand-in with a form address, as Solid's references have. */
const addBlock = Object.assign(
    async (_input: { readonly code: string }) => ok(null),
    { url: '/_server/add-block' }
)

export const formOptionsMutations = createMutationRegistry({
    id: 'formOptions',
    mutations: { addBlock: { run: addBlock, invalidates: [] } },
})

/**
 * A kit `Form` with #973's field options, for `form-options.test.ts`: a
 * title per error tag, a hidden label, "Optional" after a label, a
 * full-width tile, a track switch, and a pinned submit bar.
 */
export function FormOptionsView(props: {
    readonly state: { readonly status: FormStatus }
    readonly send: (msg: never) => void
}) {
    return (
        <Form
            mutation={formOptionsMutations.addBlock}
            status={props.state.status}
            errorTitle={{
                RateLimited: 'Too many tries. Wait a minute.',
                BlockNotFound: "That code doesn't match a BLOCK.",
            }}
            onSubmit={() => {}}
        >
            <FormField
                name="invite"
                label="Email to invite"
                hideLabel
                placeholder="name@example.com"
            />
            <FormTextArea
                name="why"
                label="Why do you want in?"
                optional="Optional"
            />
            <FormCodeField
                name="code"
                label="Code"
                length={4}
                optional="Optional"
            />
            <FormChoiceTiles
                name="look"
                label="Pick a look"
                hideLabel
                options={[
                    { value: 'a', label: 'A' },
                    { value: 'none', label: 'None of these', span: 'full' },
                ]}
            />
            <FormSegmentedControl
                name="balance"
                label="Balance"
                variant="track"
                optional="Optional"
                options={[
                    { value: 'easy', label: 'Easy' },
                    { value: 'hard', label: 'Hard' },
                ]}
            />
            <StickyBottomBar
                center={
                    <FormSubmit pendingLabel="Adding...">
                        Add a BLOCK
                    </FormSubmit>
                }
            />
        </Form>
    )
}
