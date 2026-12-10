/** @jsxImportSource @solidjs/web */

import { Show, type Element as SolidElement } from 'solid-js'

/** What every field's label takes: its text, hidden or not, and an optional word. */
interface LabelText {
    readonly label: string
    /** Keeps the label for screen readers only (`kit-sr-only`). */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
}

const labelClass = (hide: boolean | undefined): string =>
    hide === true ? 'ui-field-label kit-sr-only' : 'ui-field-label'

/** The label's words, then the optional word in its own muted span. */
const words = (props: LabelText): SolidElement => (
    <>
        {props.label}
        <Show when={props.optional}>
            {(optional) => (
                <>
                    {' '}
                    <span class="ui-field-optional">{optional()}</span>
                </>
            )}
        </Show>
    </>
)

/**
 * A field's `<label for>`: `Field` and the form fields draw theirs with it.
 *
 * @example
 * ```tsx
 * <FieldLabel label="Why do you want in?" for="why" optional="Optional" />
 * ```
 */
export function FieldLabel(
    props: LabelText & { readonly for: string }
): SolidElement {
    return (
        <label class={labelClass(props.hideLabel)} for={props.for}>
            {words(props)}
        </label>
    )
}

/** A fieldset's `<legend>`, for `SegmentedControl` and `ChoiceTiles`. */
export function FieldLegend(props: LabelText): SolidElement {
    return <legend class={labelClass(props.hideLabel)}>{words(props)}</legend>
}
