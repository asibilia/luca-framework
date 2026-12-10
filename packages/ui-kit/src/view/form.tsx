/** @jsxImportSource @solidjs/web */

import { getRequestEvent, isServer } from '@solidjs/web'
import {
    createContext,
    createMemo,
    useContext,
    type Accessor,
    type Element as SolidElement,
} from 'solid-js'

import { requestUrl } from './router.ts'

import {
    fieldErrorOf,
    flashViewFor,
    formErrorTagOf,
    formFieldsOf,
    formMessageOf,
    isFormFailed,
    isFormPending,
    type FlashView,
    type FormFields,
    type FormFlash,
    type FormStatus,
} from '../logic/form-state.ts'
import type { MutationDef } from '../logic/mutation-def.ts'
import type { Tagged } from '../logic/result.ts'
import {
    Field,
    FormFrame,
    HiddenInput,
    Notice,
    SubmitButton,
    TextInput,
    type ButtonShape,
    type ButtonVariant,
    type TextInputMode,
} from '../ui/index.ts'

export interface FormContextValue {
    /** The status the form shows: the model's, or a no-JS submission's while the model is Idle. */
    readonly status: Accessor<FormStatus>
    /** The value a field renders with (what a no-JS submission typed). */
    readonly value: (name: string) => string | undefined
    readonly idPrefix: string
}

const FormContext = createContext<FormContextValue | null>(null, {
    name: 'KitForm',
})

/** Kit-internal: the enclosing `<Form>`'s context, for its field parts (`form-fields.tsx`). */
export function useForm(part: string): FormContextValue {
    const form = useContext(FormContext)
    if (!form) throw new Error(`<${part}> must be inside a kit <Form>.`)
    return form
}

/**
 * This request's no-JS form outcome (`locals.flash`, decoded from Solid's
 * flash cookie by the Worker / dev middleware). Server only.
 */
function requestFlash(): FormFlash | undefined {
    if (!isServer) return undefined
    const flash = getRequestEvent()?.locals?.formFlash as FormFlash | undefined
    return flash && typeof flash === 'object' ? flash : undefined
}

export interface FormProps<Input, T, E extends Tagged> {
    /** The registered mutation this form runs (`featureMutations.key`). */
    readonly mutation: MutationDef<Input, T, E>
    /** The form's status from its model (`formSubmitting`, `formStatusOf(result)`). */
    readonly status: FormStatus
    /** With JS: the form's fields; send a Message (`(fields) => send({ _tag: "Submitted", fields })`). */
    readonly onSubmit: (fields: FormFields) => void
    /**
     * Where a no-JS submission goes after success (the `_next` hidden field
     * the server's `formActionHandler` reads; built with `hrefFor`). Without
     * it, success comes back to this page (`_return`). With JS, `update`
     * decides (a `navigate` Command).
     */
    readonly next?: string
    /**
     * Shown while the form's status is `Succeeded`: after a JS submit (the
     * model's status) and after a no-JS post that came back to this page
     * (the flash outcome), so both ways show the same confirmation.
     */
    readonly success?: SolidElement
    /**
     * The title of the notice a failed submit shows (default "Couldn't
     * submit"); its message is the description. One string for every
     * failure, or a title per error tag (`{ RateLimited: "Too many tries" }`,
     * also `ValidationFailed` and `Unexpected`): a tag with no title keeps
     * the default. Used for the model's status and a no-JS post's alike.
     */
    readonly errorTitle?:
        | string
        | Partial<Record<E['_tag'] | 'ValidationFailed' | 'Unexpected', string>>
    /** `stack` (the default): one column; `inline`: the fields and the submit in one row that wraps. */
    readonly layout?: 'stack' | 'inline'
    readonly testId?: string
    readonly children: SolidElement
}

const DEFAULT_ERROR_TITLE = "Couldn't submit"

/** The failure notice's title: one string, or the status's tag's from a map. */
function errorTitleFor({
    titles,
    status,
}: {
    readonly titles:
        | string
        | Readonly<Partial<Record<string, string>>>
        | undefined
    readonly status: FormStatus
}): string {
    if (titles === undefined) return DEFAULT_ERROR_TITLE
    if (typeof titles === 'string') return titles
    const tag = formErrorTagOf(status)
    return (tag === undefined ? undefined : titles[tag]) ?? DEFAULT_ERROR_TITLE
}

/**
 * A form bound to a registered mutation. Works without JS and is enhanced
 * when JS runs:
 *
 * - **Without JS**, it is a real `<form method="post" action={mutation.url}>`:
 *   the browser posts the fields to the server function; the server's
 *   `formActionHandler` answers 303 to `_next` on success, else back to
 *   this page (`_return`), with the outcome in a one-shot flash
 *   (`locals.formFlash`), and this form renders that outcome:
 *   field errors from `ValidationFailed.field_errors` at their fields, other
 *   failures as a notice, the typed values back in their inputs, and
 *   `success` after a success that came back to this page.
 * - **With JS**, a submit sends `onSubmit(fields)` (a Message). The model
 *   returns a Command that runs the mutation (`ctx.mutate`), and its result
 *   comes back as a Message whose `update` sets `status`
 *   (`formStatusOf(result)`): pending, field errors and the notice all
 *   come from `status`, as data, and so does `success`.
 *
 * Fields are `<FormField name label />`; the button is `<FormSubmit>`.
 * Both read this form's status (closed parts: no error props to wire).
 *
 * @example
 * ```tsx
 * <Form mutation={accountMutations.signIn} status={signIn().form}
 *   onSubmit={(fields) => send({ _tag: "SignInSubmitted", fields })} next={nextHref(signIn())}>
 *   <FormField name="displayName" label="Display name" autocomplete="nickname" />
 *   <FormSubmit pendingLabel="Signing in...">Sign in</FormSubmit>
 * </Form>
 * ```
 */
export function Form<Input, T, E extends Tagged>(
    props: FormProps<Input, T, E>
): SolidElement {
    const url = props.mutation.url
    // Serialized into the hydration payload: the browser adopts what the
    // server rendered (a no-JS outcome), so hydration matches.
    const flash = createMemo(
        async (): Promise<FlashView> =>
            flashViewFor({ flash: requestFlash(), formUrl: url }),
        {
            ssrSource: 'server',
        }
    )
    const status = createMemo<FormStatus>(() =>
        props.status._tag === 'Idle' ? flash().status : props.status
    )
    // Stable for the form's life (the flash never changes after render), so
    // an input's server value never resets what the user typed since.
    const value = (name: string): string | undefined => flash().values[name]
    const context: FormContextValue = {
        status,
        value,
        idPrefix: `form-${props.mutation.id.replace(/[^A-Za-z0-9_-]/g, '-')}`,
    }
    const message = () => formMessageOf(status())
    // Where the server's form handler sends a no-JS post back to (pages send
    // no Referer: `Referrer-Policy: no-referrer`). The URL asked for, even
    // when a route guard answered the NotFound page for it.
    const returnTo = requestUrl()

    return (
        <FormContext value={context}>
            <FormFrame
                action={url}
                testId={props.testId}
                layout={props.layout}
                busy={isFormPending(status())}
                onSubmit={(data) => props.onSubmit(formFieldsOf(data))}
            >
                {message() ? (
                    <Notice
                        tone="danger"
                        title={errorTitleFor({
                            titles: props.errorTitle,
                            status: status(),
                        })}
                        description={message()}
                    />
                ) : null}
                {status()._tag === 'Succeeded' ? props.success : null}
                <HiddenInput name="_return" value={returnTo} />
                {props.next ? (
                    <HiddenInput name="_next" value={props.next} />
                ) : null}
                {props.children}
            </FormFrame>
        </FormContext>
    )
}

/**
 * A labelled text field of the enclosing `<Form>`: its error (from the
 * form's status) shows under it, and a no-JS re-render keeps what was typed
 * (never for `type="password"`).
 */
export function FormField(props: {
    readonly name: string
    readonly label: string
    readonly type?: 'text' | 'email' | 'password' | 'search'
    readonly autocomplete?: string
    readonly hint?: string
    readonly required?: boolean
    /** Prefilled value when the form has nothing typed (e.g. the current display name). */
    readonly initial?: string
    /** The most characters it takes (`maxlength`). */
    readonly maxLength?: number
    /** Which keyboard a phone shows (`inputmode`). */
    readonly inputMode?: TextInputMode
    /** How a phone keyboard capitalizes what is typed. */
    readonly autocapitalize?: 'off' | 'characters' | 'words' | 'sentences'
    /** Whether the browser checks the spelling. */
    readonly spellcheck?: boolean
    readonly placeholder?: string
    /** Keeps the label for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
    readonly testId?: string
}): SolidElement {
    const form = useForm('FormField')
    const id = `${form.idPrefix}-${props.name}`
    const error = () =>
        fieldErrorOf({ status: form.status(), field: props.name })
    const typed = () =>
        props.type === 'password'
            ? undefined
            : (form.value(props.name) ?? props.initial)
    return (
        <Field
            label={props.label}
            for={id}
            hint={props.hint}
            error={error()}
            hideLabel={props.hideLabel}
            optional={props.optional}
        >
            <TextInput
                id={id}
                name={props.name}
                type={props.type}
                autocomplete={props.autocomplete}
                required={props.required}
                defaultValue={typed()}
                invalid={error() !== undefined}
                maxLength={props.maxLength}
                inputMode={props.inputMode}
                autocapitalize={props.autocapitalize}
                spellcheck={props.spellcheck}
                placeholder={props.placeholder}
                testId={props.testId}
            />
        </Field>
    )
}

/**
 * The enclosing `<Form>`'s submit button: disabled, with `pendingLabel`,
 * while it submits; shows `failedLabel` (when given) while the form's
 * status is `Failed` or `Rejected` (JS submit and refused no-JS re-render
 * alike). It takes `SubmitButton`'s look and shape (`variant`, `size`,
 * `fullWidth`, `edge`), so a form's submit can be the page's 52 px
 * full-width call to action.
 */
export function FormSubmit(
    props: ButtonShape & {
        readonly pendingLabel: string
        /** Shown instead of `children` while the enclosing `Form` is `Failed` or `Rejected`. */
        readonly failedLabel?: string
        readonly variant?: ButtonVariant
        readonly testId?: string
        readonly children: SolidElement
    }
): SolidElement {
    const form = useForm('FormSubmit')
    const pending = () => isFormPending(form.status())
    const failed = () => isFormFailed(form.status())
    return (
        <SubmitButton
            variant={props.variant}
            size={props.size}
            fullWidth={props.fullWidth}
            edge={props.edge}
            disabled={pending()}
            testId={props.testId}
        >
            {pending()
                ? props.pendingLabel
                : failed() && props.failedLabel !== undefined
                  ? props.failedLabel
                  : props.children}
        </SubmitButton>
    )
}
