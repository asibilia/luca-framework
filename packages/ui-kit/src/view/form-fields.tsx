/** @jsxImportSource @solidjs/web */

import { For, untrack, type Element as SolidElement } from 'solid-js'

import { useForm } from './form.tsx'

import { fieldErrorOf, isFormFailed } from '../logic/form-state.ts'
import {
    ChoiceTiles,
    Field,
    SegmentedControl,
    type ChoiceOption,
    type ChoiceTileOption,
    type TextInputMode,
} from '../ui/index.ts'

/**
 * The kit `Form`'s fields beyond a text input: each reads the form's status
 * for its field error and a no-JS post's typed value, as `FormField` does.
 */

/** This field's id, its error, the value it renders with, and the form's status. */
function bind(part: string, name: string, initial: () => string | undefined) {
    const form = useForm(part)
    const id = `${form.idPrefix}-${name}`
    const error = () => fieldErrorOf({ status: form.status(), field: name })
    const value = () => form.value(name) ?? initial()
    return { id, error, value, status: form.status }
}

/**
 * A labelled text area of the enclosing `<Form>`: its field error shows
 * under it, and a no-JS re-render keeps what was typed. Uncontrolled: the
 * value is read once, so a re-render never resets what the user typed.
 *
 * @example
 * ```tsx
 * <FormTextArea name="heard_from" label="How did you hear about us?" maxLength={200} rows={3} />
 * ```
 */
export function FormTextArea(props: {
    readonly name: string
    readonly label: string
    readonly hint?: string
    readonly rows?: number
    /** The most characters it takes (`maxlength`). */
    readonly maxLength?: number
    readonly required?: boolean
    /** Prefilled value when the form has nothing typed. */
    readonly initial?: string
    readonly placeholder?: string
    /** Keeps the label for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
    readonly testId?: string
}): SolidElement {
    const field = bind('FormTextArea', props.name, () => props.initial)
    // Read once: the DOM owns the value after first render.
    const initial = untrack(() => field.value() ?? '')
    return (
        <Field
            label={props.label}
            for={field.id}
            hint={props.hint}
            error={field.error()}
            hideLabel={props.hideLabel}
            optional={props.optional}
        >
            <textarea
                class="ui-textarea"
                id={field.id}
                name={props.name}
                rows={props.rows ?? 4}
                maxlength={props.maxLength}
                required={props.required}
                placeholder={props.placeholder}
                aria-invalid={field.error() === undefined ? undefined : 'true'}
                aria-describedby={
                    field.error() === undefined
                        ? undefined
                        : `${field.id}-error`
                }
                data-testid={props.testId}
            >
                {initial}
            </textarea>
        </Field>
    )
}

/** One drawn box of a code field; `groupEnd` draws the gap after its group. */
interface CodeBox {
    readonly id: string
    readonly groupEnd: boolean
}

/** Spare characters a code field takes beyond its separators: a space either side of a dash, or a separator where no group is drawn. */
const CODE_SLACK = 2

/**
 * The `length` boxes of a code field, the last of each group in `groups`
 * marked, and its `maxLength`: `length`, plus one per gap between groups,
 * plus two spare, so a code pasted with its separators fits whole
 * ("ABCD-EFGH", "ABCD - EFGH", or "123 456" with no groups drawn).
 */
export function codeBoxes({
    length,
    groups,
}: {
    readonly length: number
    readonly groups?: readonly number[]
}): { readonly boxes: readonly CodeBox[]; readonly maxLength: number } {
    const ends = new Set<number>()
    let at = 0
    for (const size of groups ?? []) {
        at += size
        if (at < length) ends.add(at - 1)
    }
    const boxes = Array.from({ length }, (_, i) => ({
        id: String(i),
        groupEnd: ends.has(i),
    }))
    return { boxes, maxLength: length + ends.size + CODE_SLACK }
}

/**
 * A one-time code field of the enclosing `<Form>` ("K4F7-9QXM"), drawn as
 * one box per character over one real `<input>`, so typing, pasting and
 * autofill (`autocomplete="one-time-code"`) all work with JS off. Its
 * `maxlength` is `length` plus one per gap between groups plus two spare,
 * so a code pasted with its separators ("ABCD-EFGH", "123 456") is not cut
 * short; the boxes are decoration
 * (`aria-hidden`), with a gap after each group in `groups` (`[4, 4]`).
 *
 * The value is posted as typed, separators and all: the server normalises
 * it (strips dashes and spaces, upper-cases it) before checking it. There
 * is no paste handler (a DOM write outside a render is not allowed). When
 * `required` is set, `minlength` is set to `length`, so a part-filled code
 * leaves the enclosing `<form>` `:invalid` until all characters are entered.
 * While the enclosing `<Form>`'s status is `Failed` or `Rejected` (JS or
 * no-JS re-render), `.ui-code-field--failed` is added so the boxes read
 * `--ui-code-field-box-failed-border`.
 *
 * @example
 * ```tsx
 * <FormCodeField name="code" label="Code on your BLOCK" length={8} groups={[4, 4]} />
 * ```
 */
export function FormCodeField(props: {
    readonly name: string
    readonly label: string
    /** How many characters the code has (and the boxes drawn). */
    readonly length: number
    /** Group sizes: a gap is drawn after each group but the last. */
    readonly groups?: readonly number[]
    readonly hint?: string
    /** Which keyboard a phone shows (`text`, the default, or `numeric` for digits). */
    readonly inputMode?: TextInputMode
    readonly required?: boolean
    /** Keeps the label for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
    readonly testId?: string
}): SolidElement {
    const field = bind('FormCodeField', props.name, () => undefined)
    const initial = untrack(() => field.value() ?? '')
    const code = () => codeBoxes({ length: props.length, groups: props.groups })
    const failed = () => isFormFailed(field.status())
    return (
        <Field
            label={props.label}
            for={field.id}
            hint={props.hint}
            error={field.error()}
            hideLabel={props.hideLabel}
            optional={props.optional}
        >
            <div
                class={['ui-code-field', { 'ui-code-field--failed': failed() }]}
            >
                <div class="ui-code-field-boxes" aria-hidden="true">
                    <For each={code().boxes} keyed={(box: CodeBox) => box.id}>
                        {(box) => (
                            <span
                                class={[
                                    'ui-code-field-box',
                                    {
                                        'ui-code-field-box--group-end':
                                            box().groupEnd,
                                    },
                                ]}
                            />
                        )}
                    </For>
                </div>
                <input
                    class="ui-code-field-input"
                    id={field.id}
                    name={props.name}
                    type="text"
                    value={initial}
                    minlength={props.required ? props.length : undefined}
                    maxlength={code().maxLength}
                    autocomplete="one-time-code"
                    autocapitalize="characters"
                    spellcheck="false"
                    inputmode={props.inputMode ?? 'text'}
                    required={props.required}
                    aria-invalid={
                        field.error() === undefined ? undefined : 'true'
                    }
                    aria-describedby={
                        field.error() === undefined
                            ? undefined
                            : `${field.id}-error`
                    }
                    data-testid={props.testId}
                />
            </div>
        </Field>
    )
}

/**
 * `ChoiceTiles` bound to the enclosing `<Form>`: the checked tile is a
 * no-JS post's value (else `initial`), and the field's error shows under the
 * tiles. Native radios, so it posts with JS off. `media` is a render prop:
 * pass it in the island's own JSX.
 */
export function FormChoiceTiles(props: {
    readonly name: string
    readonly label: string
    readonly options: readonly ChoiceTileOption[]
    readonly media?: (option: ChoiceTileOption) => SolidElement
    readonly columns?: 2 | 3
    /** The tile checked when the form has nothing posted. */
    readonly initial?: string
    readonly required?: boolean
    /** Keeps the label for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
    readonly testId?: string
}): SolidElement {
    const field = bind('FormChoiceTiles', props.name, () => props.initial)
    return (
        <ChoiceTiles
            label={props.label}
            name={props.name}
            value={field.value()}
            options={props.options}
            media={props.media}
            columns={props.columns}
            hideLabel={props.hideLabel}
            optional={props.optional}
            required={props.required}
            error={field.error()}
            testId={props.testId}
        />
    )
}

/**
 * `SegmentedControl` bound to the enclosing `<Form>`, with its
 * `asideOptions` and `variant`: the checked value is a no-JS post's value (else
 * `initial`), and the field's error shows under it.
 */
export function FormSegmentedControl(props: {
    readonly name: string
    readonly label: string
    readonly options: readonly ChoiceOption[]
    readonly asideOptions?: readonly ChoiceOption[]
    /** `chips` (the default) or one `track` with a thumb on the choice. */
    readonly variant?: 'chips' | 'track'
    readonly initial?: string
    /** Keeps the label for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
    readonly testId?: string
}): SolidElement {
    const field = bind('FormSegmentedControl', props.name, () => props.initial)
    return (
        <div
            class={[
                'ui-field',
                { 'ui-field--invalid': field.error() !== undefined },
            ]}
        >
            <SegmentedControl
                label={props.label}
                name={props.name}
                value={field.value()}
                options={props.options}
                asideOptions={props.asideOptions}
                variant={props.variant}
                hideLabel={props.hideLabel}
                optional={props.optional}
                testId={props.testId}
            />
            {field.error() === undefined ? null : (
                <p class="ui-field-error" role="alert">
                    {field.error()}
                </p>
            )}
        </div>
    )
}
