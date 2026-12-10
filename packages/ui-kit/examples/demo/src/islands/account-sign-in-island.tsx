import {
    createModel,
    Form,
    FormField,
    FormSubmit,
} from '@alecsibilia/ui-kit/view'

import { createSignInCommands } from '../commands/account.commands.ts'
import { initialSignInModel, updateSignIn } from '../models/account.model.ts'
import { accountMutations } from '../mutations/account.mutations.ts'

/**
 * Island: the sign-in form, enhanced. Without JS the same server HTML
 * posts to `signIn` and the server redirects to `next` (or back here with
 * field errors); with JS it is a Message, the mutation, then `Navigate`.
 */
export default function SignInIsland(props: { readonly next: string }) {
    const [signIn, send] = createModel({
        init: initialSignInModel,
        update: updateSignIn,
        commands: createSignInCommands(),
    })
    return (
        <Form
            mutation={accountMutations.signIn}
            status={signIn().form}
            next={props.next}
            testId="sign-in-form"
            onSubmit={(fields) =>
                send({ _tag: 'Submitted', fields, next: props.next })
            }
        >
            <FormField
                name="display_name"
                label="Display name"
                autocomplete="nickname"
                hint="2 to 32 letters, digits, spaces, dots, dashes or underscores."
                testId="sign-in-name"
            />
            <FormSubmit
                pendingLabel="Signing in..."
                size="lg"
                fullWidth
                edge
                testId="sign-in-submit"
            >
                Sign in
            </FormSubmit>
        </Form>
    )
}
