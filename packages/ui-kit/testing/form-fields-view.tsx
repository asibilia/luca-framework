import type { FormStatus } from '../src/logic/form-state.ts'
import { ok } from '../src/logic/result.ts'
import {
    createMutationRegistry,
    Form,
    FormChoiceTiles,
    FormCodeField,
    FormSegmentedControl,
    FormSubmit,
    FormTextArea,
} from '../src/view/index.ts'

/** A server function stand-in with a form address, as Solid's references have. */
const join = Object.assign(
    async (_input: { readonly code: string }) => ok(null),
    {
        url: '/_server/join',
    }
)

export const formFieldsMutations = createMutationRegistry({
    id: 'formFields',
    mutations: { join: { run: join, invalidates: [] } },
})

const LOOKS = [
    { value: 'ember', label: 'Ember', description: 'Warm reds' },
    { value: 'frost', label: 'Frost', description: 'Cold blues' },
    { value: 'moss', label: 'Moss' },
] as const

const SCALE = [
    { value: '1', label: '1' },
    { value: '2', label: '2' },
    { value: '3', label: '3' },
] as const

/**
 * A kit `Form` with every field part beyond the text input, for
 * `form-fields.test.ts`: a text area, an eight-box code in two groups, a six-box PIN with no groups,
 * picture tiles (media drawn here, in the view's own JSX) and a scale with
 * an option set apart.
 */
export function FormFieldsView(props: {
    readonly state: { readonly status: FormStatus }
    readonly send: (msg: never) => void
}) {
    return (
        <Form
            mutation={formFieldsMutations.join}
            status={props.state.status}
            onSubmit={() => {}}
        >
            <FormTextArea
                name="heard_from"
                label="How did you hear about us?"
                maxLength={200}
                rows={3}
                testId="heard-from"
            />
            <FormCodeField
                name="code"
                label="Code on your BLOCK"
                length={8}
                groups={[4, 4]}
                hint="Eight letters and digits."
                required
                testId="block-code"
            />
            <FormCodeField
                name="pin"
                label="Six-digit PIN"
                length={6}
                inputMode="numeric"
            />
            <FormChoiceTiles
                name="look"
                label="Pick a look"
                options={LOOKS}
                initial="frost"
                columns={3}
                media={(option) => <b data-testid={`media-${option.value}`} />}
                testId="looks"
            />
            <FormSegmentedControl
                name="rating"
                label="How was it?"
                options={SCALE}
                asideOptions={[{ value: 'none', label: 'Haven’t used it' }]}
                testId="rating"
            />
            <FormSubmit pendingLabel="Joining...">Join</FormSubmit>
        </Form>
    )
}
