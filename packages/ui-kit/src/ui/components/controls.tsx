/** @jsxImportSource @solidjs/web */

import { Show, untrack, type Element as SolidElement } from 'solid-js'

/** A button's size, full width and bottom edge, shared by `SubmitButton`. */
type ButtonShape = {
    /** `sm` is compact, `md` (the default) the usual height, `lg` 52 px. */
    readonly size?: 'sm' | 'md' | 'lg'
    /** Fills its container's width. */
    readonly fullWidth?: boolean
    /**
     * A 3 px bottom edge in a darker color, so the button looks pressable:
     * `--accent-edge` on primary, `--border-strong` on default, `--danger`
     * on danger.
     */
    readonly edge?: boolean
}

/** The size, width and edge classes of a `ButtonShape`. */
function shapeClasses(props: ButtonShape) {
    return {
        'ui-button--sm': props.size === 'sm',
        'ui-button--lg': props.size === 'lg',
        'ui-button--full': props.fullWidth === true,
        'ui-button--edge': props.edge === true,
    }
}

export function Button(
    props: ButtonShape & {
        readonly variant?: 'default' | 'primary' | 'danger' | 'ghost'
        readonly disabled?: boolean
        readonly onClick?: () => void
        readonly testId?: string
        /** Names this part for the `focus({ id })` Command. */
        readonly focusId?: string
        readonly children: SolidElement
    }
): SolidElement {
    return (
        <button
            type="button"
            data-testid={props.testId}
            data-focus-id={props.focusId}
            disabled={props.disabled}
            class={[
                'ui-button',
                {
                    'ui-button--primary': props.variant === 'primary',
                    'ui-button--danger': props.variant === 'danger',
                    'ui-button--ghost': props.variant === 'ghost',
                },
                shapeClasses(props),
            ]}
            onClick={() => props.onClick?.()}
        >
            {props.children}
        </button>
    )
}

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
    readonly children: SolidElement
}): SolidElement {
    return (
        <form
            method="post"
            action={props.action}
            class="ui-form"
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
    readonly children: SolidElement
}): SolidElement {
    return (
        <div
            class={['ui-field', { 'ui-field--invalid': Boolean(props.error) }]}
        >
            <label class="ui-field-label" for={props.for}>
                {props.label}
            </label>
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
            aria-invalid={props.invalid ? 'true' : undefined}
            aria-describedby={props.invalid ? `${props.id}-error` : undefined}
            data-testid={props.testId}
            data-focus-id={props.focusId}
        />
    )
}

/** The form's submit button; `disabled` while the submission runs. */
export function SubmitButton(
    props: ButtonShape & {
        readonly variant?: 'primary' | 'default' | 'danger'
        readonly disabled?: boolean
        readonly testId?: string
        /** Names this part for the `focus({ id })` Command. */
        readonly focusId?: string
        readonly children: SolidElement
    }
): SolidElement {
    return (
        <button
            type="submit"
            data-testid={props.testId}
            data-focus-id={props.focusId}
            disabled={props.disabled}
            class={[
                'ui-button',
                {
                    'ui-button--primary':
                        !props.variant || props.variant === 'primary',
                    'ui-button--danger': props.variant === 'danger',
                },
                shapeClasses(props),
            ]}
        >
            {props.children}
        </button>
    )
}
