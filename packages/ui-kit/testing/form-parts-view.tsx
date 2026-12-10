import type { FormStatus } from '../src/logic/form-state.ts'
import { ok } from '../src/logic/result.ts'
import {
    createMutationRegistry,
    Form,
    FormField,
    FormSubmit,
} from '../src/view/index.ts'

/** A server function stand-in with a form address, as Solid's references have. */
const redeem = Object.assign(
    async (_input: { readonly code: string }) => ok(null),
    {
        url: '/_server/redeem',
    }
)

export const formPartsMutations = createMutationRegistry({
    id: 'formParts',
    mutations: { redeem: { run: redeem, invalidates: [] } },
})

/** What `FormPartsView` shows: the form's status, and the error title, failed label and layout to pass. */
export interface FormPartsState {
    readonly status: FormStatus
    readonly errorTitle?: string
    readonly failedLabel?: string
    readonly layout?: 'stack' | 'inline'
}

/**
 * A kit `Form` with the phone form parts, for `form.test.ts`: a shaped
 * `FormSubmit`, a `FormField` with every text attribute and a plain one.
 */
export function FormPartsView(props: {
    readonly state: FormPartsState
    readonly send: (msg: never) => void
}) {
    return (
        <Form
            mutation={formPartsMutations.redeem}
            status={props.state.status}
            errorTitle={props.state.errorTitle}
            layout={props.state.layout}
            testId="redeem-form"
            onSubmit={() => {}}
        >
            <FormField
                name="code"
                label="Code"
                maxLength={9}
                inputMode="text"
                autocapitalize="characters"
                spellcheck={false}
                placeholder="K4F7-9QXM"
            />
            <FormField name="note" label="Note" />
            <FormSubmit
                pendingLabel="Redeeming..."
                failedLabel={props.state.failedLabel}
                variant="primary"
                size="lg"
                fullWidth
                edge
                testId="redeem-submit"
            >
                Redeem
            </FormSubmit>
        </Form>
    )
}
