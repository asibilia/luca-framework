import type { Result as ResultValue, Tagged } from './result.ts'

/**
 * Pure form state for the kit's `<Form>` (import-free: models use it).
 *
 * A form's model holds one `FormStatus` field; `update` moves it
 * (`formSubmitting` on the submit Message, `formStatusOf(result)` on the
 * mutation's result Message) and decides what success means (navigate,
 * toast). The `<Form>` view reads it for the pending state, the field
 * errors and the form-level notice. Field errors are data from the
 * mutation's typed `ValidationFailed` (`field_errors`), never strings the
 * view parses.
 *
 * @example
 * ```ts
 * // sign-in.model.ts
 * Submitted: ({ fields }) => [{ ...model, form: formSubmitting }, [{ _tag: "SubmitSignIn", fields }]],
 * Finished: ({ result }) => [
 *   { ...model, form: formStatusOf(result) },
 *   result._tag === "Ok" ? [navigate({ href: model.next })] : [],
 * ],
 * ```
 */

/** One field's problem, as `ValidationFailed.field_errors` carries it (`field: ""` = the whole form). */
export interface FieldError {
    readonly field: string
    readonly message: string
}

/** A submitted form's values by field name (what `<Form onSubmit>` hands the Message). */
export type FormFields = Readonly<Record<string, string>>

export type FormStatus =
    /** Nothing submitted with JS yet (a no-JS submission's outcome may still show). */
    | { readonly _tag: 'Idle' }
    | { readonly _tag: 'Submitting' }
    | { readonly _tag: 'Succeeded' }
    /** The input did not decode: per-field errors (`ValidationFailed`). */
    | {
          readonly _tag: 'Rejected'
          readonly message: string
          readonly field_errors: readonly FieldError[]
      }
    /**
     * Any other failure (a typed error or `Unexpected`): one message, and
     * the error's `_tag` when known (a `Form`'s `errorTitle` map reads it).
     */
    | {
          readonly _tag: 'Failed'
          readonly message: string
          readonly errorTag?: string
      }

export const formIdle: FormStatus = { _tag: 'Idle' }
export const formSubmitting: FormStatus = { _tag: 'Submitting' }

/** What a failed mutation's error looks like to a form: a tag, a message, maybe field errors. */
export interface FormFailure extends Tagged {
    readonly message: string
    readonly field_errors?: readonly FieldError[]
}

/**
 * The status after a mutation's result: `Ok` -> `Succeeded`;
 * `ValidationFailed` with field errors -> `Rejected`; anything else ->
 * `Failed` with the error's message.
 */
export function formStatusOf(
    result: ResultValue<unknown, FormFailure>
): FormStatus {
    if (result._tag === 'Ok') return { _tag: 'Succeeded' }
    const error = result.error
    if (error._tag === 'ValidationFailed') {
        return {
            _tag: 'Rejected',
            message: error.message,
            field_errors: error.field_errors ?? [],
        }
    }
    return { _tag: 'Failed', message: error.message, errorTag: error._tag }
}

/**
 * The error tag behind a failed status: `Failed`'s `errorTag`, or
 * `ValidationFailed` for `Rejected`; `undefined` for anything else.
 *
 * @example
 * ```ts
 * formErrorTagOf(formStatusOf(err({ _tag: 'RateLimited', message: 'Wait.' }))) // 'RateLimited'
 * ```
 */
export function formErrorTagOf(status: FormStatus): string | undefined {
    if (status._tag === 'Failed') return status.errorTag
    return status._tag === 'Rejected' ? 'ValidationFailed' : undefined
}

/** The first error for `field` in a status (`undefined` when none). */
export function fieldErrorOf({
    status,
    field,
}: {
    readonly status: FormStatus
    readonly field: string
}): string | undefined {
    if (status._tag !== 'Rejected') return undefined
    return status.field_errors.find((e) => e.field === field)?.message
}

/**
 * The form-level message: a `Failed` message, or a `Rejected` one whose
 * errors don't belong to a named field (field errors show at the fields).
 */
export function formMessageOf(status: FormStatus): string | undefined {
    if (status._tag === 'Failed') return status.message
    if (status._tag !== 'Rejected') return undefined
    const loose = status.field_errors.filter((e) => e.field === '')
    if (loose.length > 0) return loose.map((e) => e.message).join(' ')
    return status.field_errors.length === 0 ? status.message : undefined
}

/** Whether the form is waiting for its mutation. */
export function isFormPending(status: FormStatus): boolean {
    return status._tag === 'Submitting'
}

/** Whether the form's last submission failed (`Failed` or `Rejected`). */
export function isFormFailed(status: FormStatus): boolean {
    return status._tag === 'Failed' || status._tag === 'Rejected'
}

/** A `FormData` as plain fields (string values only; files are dropped). */
export function formFieldsOf(data: {
    forEach(cb: (value: unknown, key: string) => void): void
}): FormFields {
    const fields: Record<string, string> = {}
    data.forEach((value, key) => {
        if (typeof value === 'string' && !(key in fields)) fields[key] = value
    })
    return fields
}

/**
 * The outcome of a form posted without JS, as the server hands it to the
 * next render on `locals.formFlash` (decoded from Solid's flash cookie by
 * the Worker / dev middleware; `readFormFlash` in `@alecsibilia/ui-kit/server`): which
 * form (`action`), what was typed (`values`) and what came back. Plain data.
 */
export interface FormFlash {
    readonly action: string
    readonly values: Readonly<Record<string, string>>
    readonly outcome:
        | { readonly _tag: 'Returned'; readonly result: unknown }
        | { readonly _tag: 'Thrown' }
        | { readonly _tag: 'Truncated' }
}

/** What a `<Form>` shows from a no-JS submission of its own mutation. */
export interface FlashView {
    readonly status: FormStatus
    readonly values: FormFields
}

const NO_FLASH: FlashView = { status: formIdle, values: {} }

/** Shown when a no-JS submission threw (the details stay in the server log). */
export const FORM_UNEXPECTED_MESSAGE = 'Something went wrong. Try again.'

function pathOf(url: string): string {
    const noOrigin = url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?]*/i, '')
    return noOrigin.split('?')[0] ?? noOrigin
}

function isResult(value: unknown): value is ResultValue<unknown, FormFailure> {
    if (!value || typeof value !== 'object') return false
    const result = value as {
        readonly _tag?: unknown
        readonly error?: { readonly _tag?: unknown }
    }
    return (
        result._tag === 'Ok' ||
        (result._tag === 'Err' && typeof result.error?._tag === 'string')
    )
}

/**
 * The flash for the form posting to `formUrl` (its status and typed
 * values), or an idle view when the flash is for another form or absent.
 */
export function flashViewFor({
    flash,
    formUrl,
}: {
    readonly flash: FormFlash | undefined
    readonly formUrl: string
}): FlashView {
    if (
        !flash ||
        typeof flash.action !== 'string' ||
        pathOf(flash.action) !== pathOf(formUrl)
    ) {
        return NO_FLASH
    }
    const outcome = flash.outcome
    if (outcome._tag === 'Thrown') {
        return {
            status: {
                _tag: 'Failed',
                message: FORM_UNEXPECTED_MESSAGE,
                errorTag: 'Unexpected',
            },
            values: flash.values,
        }
    }
    if (outcome._tag === 'Returned' && isResult(outcome.result)) {
        const status = formStatusOf(outcome.result)
        return {
            status,
            values: status._tag === 'Succeeded' ? {} : flash.values,
        }
    }
    return NO_FLASH
}
