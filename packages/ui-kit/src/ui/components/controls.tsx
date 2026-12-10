/** @jsxImportSource @solidjs/web */

import { Show, untrack, type Element as SolidElement } from 'solid-js'

import { FieldLabel } from './field-label.tsx'

export function TextArea(props: {
    readonly label: string
    readonly value: string
    readonly placeholder?: string
    readonly rows?: number
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    readonly onInput: (value: string) => void
}): SolidElement {
    return (
        <label class="ui-field">
            <span class="ui-field-label">{props.label}</span>
            <textarea
                class="ui-textarea"
                data-testid={props.testId}
                data-focus-id={props.focusId}
                rows={props.rows ?? 4}
                placeholder={props.placeholder}
                value={props.value}
                onInput={(e) => props.onInput(e.currentTarget.value)}
            />
        </label>
    )
}

/**
 * A `<form method="post">` to `action` (a server function's form address).
 * Without JS the browser posts it; with JS a submit calls `onSubmit` with
 * the form's data instead. Used by the kit's `<Form>`; app code uses that.
 */
export function FormFrame(props: {
    readonly action: string
    readonly onSubmit: (data: FormData) => void
    readonly testId?: string
    readonly busy?: boolean
    /** `stack` (the default): one column; `inline`: one row that wraps. */
    readonly layout?: 'stack' | 'inline'
    readonly children: SolidElement
}): SolidElement {
    return (
        <form
            method="post"
            action={props.action}
            class={[
                'ui-form',
                { 'ui-form--inline': props.layout === 'inline' },
            ]}
            data-testid={props.testId}
            aria-busy={props.busy ? 'true' : undefined}
            novalidate
            onSubmit={(e) => {
                e.preventDefault()
                props.onSubmit(new FormData(e.currentTarget))
            }}
        >
            {props.children}
        </form>
    )
}

/** A hidden form value (e.g. where to go after a no-JS submit). */
export function HiddenInput(props: {
    readonly name: string
    readonly value: string
}): SolidElement {
    return <input type="hidden" name={props.name} value={props.value} />
}

/**
 * A labelled form field: label, the control (`children`), an optional
 * hint, and an error slot (`role="alert"`) shown when `error` is set.
 */
export function Field(props: {
    readonly label: string
    /** Ties the label to the control (`TextInput`'s `id`). */
    readonly for: string
    readonly hint?: string
    readonly error?: string
    /** Keeps the label for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <div
            class={['ui-field', { 'ui-field--invalid': Boolean(props.error) }]}
        >
            <FieldLabel
                label={props.label}
                for={props.for}
                hideLabel={props.hideLabel}
                optional={props.optional}
            />
            {props.children}
            <Show when={props.hint}>
                {(hint) => <p class="ui-field-hint">{hint()}</p>}
            </Show>
            <Show when={props.error}>
                {(error) => (
                    <p
                        class="ui-field-error"
                        role="alert"
                        id={`${props.for}-error`}
                    >
                        {error()}
                    </p>
                )}
            </Show>
        </div>
    )
}

/** The keyboards a text field can ask a phone for (`inputmode`). */
export type TextInputMode =
    | 'text'
    | 'email'
    | 'numeric'
    | 'decimal'
    | 'tel'
    | 'url'
    | 'search'

/**
 * A single-line text input. Uncontrolled: `defaultValue` is what the server
 * rendered (a re-rendered no-JS form keeps the typed value); the browser
 * owns what the user types until the form submits.
 */
export function TextInput(props: {
    readonly id: string
    readonly name: string
    readonly type?: 'text' | 'email' | 'password' | 'search'
    readonly defaultValue?: string
    readonly autocomplete?: string
    readonly required?: boolean
    readonly invalid?: boolean
    /** The most characters it takes (`maxlength`). */
    readonly maxLength?: number
    /** Which keyboard a phone shows (`inputmode`). */
    readonly inputMode?: TextInputMode
    /** How a phone keyboard capitalizes what is typed. */
    readonly autocapitalize?: 'off' | 'characters' | 'words' | 'sentences'
    /** Whether the browser checks the spelling (`spellcheck`). */
    readonly spellcheck?: boolean
    readonly placeholder?: string
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
}): SolidElement {
    // Read once: the DOM owns the value after first render (a reactive
    // `value` would overwrite what the user typed).
    const initial = untrack(() => props.defaultValue ?? '')
    return (
        <input
            class="ui-input"
            id={props.id}
            name={props.name}
            type={props.type ?? 'text'}
            value={initial}
            autocomplete={props.autocomplete}
            required={props.required}
            maxlength={props.maxLength}
            inputmode={props.inputMode}
            autocapitalize={props.autocapitalize}
            spellcheck={
                props.spellcheck === undefined
                    ? undefined
                    : props.spellcheck
                      ? 'true'
                      : 'false'
            }
            placeholder={props.placeholder}
            aria-invalid={props.invalid ? 'true' : undefined}
            aria-describedby={props.invalid ? `${props.id}-error` : undefined}
            data-testid={props.testId}
            data-focus-id={props.focusId}
        />
    )
}
