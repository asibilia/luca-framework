/** @jsxImportSource @solidjs/web */

import { For, Show, type Element as SolidElement } from 'solid-js'

import { FieldLegend } from './field-label.tsx'
import { clamp, exactNumber, STEP_KEYS } from './step-keys.ts'

/** One choice in a `Select` or `SegmentedControl`. */
export interface ChoiceOption {
    readonly value: string
    readonly label: string
}

const byValue = (option: ChoiceOption) => option.value

/**
 * A labelled native `<select>`. Posted by the kit's `<Form>` under `name`
 * with JS off; with JS, `onChange` gets the chosen value.
 */
export function Select(props: {
    readonly label: string
    readonly name: string
    readonly value: string
    readonly options: readonly ChoiceOption[]
    readonly disabled?: boolean
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    readonly onChange?: (value: string) => void
}): SolidElement {
    return (
        <label class="ui-field">
            <span class="ui-field-label">{props.label}</span>
            <select
                class="ui-input ui-select"
                name={props.name}
                disabled={props.disabled}
                data-testid={props.testId}
                data-focus-id={props.focusId}
                onChange={(e) => props.onChange?.(e.currentTarget.value)}
            >
                <For each={props.options} keyed={byValue}>
                    {(option) => (
                        <option
                            value={option().value}
                            selected={option().value === props.value}
                        >
                            {option().label}
                        </option>
                    )}
                </For>
            </select>
        </label>
    )
}

/**
 * A radio/segmented control for a draft choice: native radios in a
 * `<fieldset>` named by its `<legend>`. A choice that changes what the page
 * shows is a URL search param shown with `Tabs` instead. `focusId` names the
 * checked radio (the first one when none is checked), the one Tab reaches.
 *
 * `asideOptions` are more values of the same field drawn apart, as chips
 * after the segments ("Haven't used it" beside a five-step scale): the same
 * `name`, so the form posts one of them or a segment.
 *
 * `variant` draws the segments as separate `chips` (the default) or as one
 * `track` whose checked segment is a thumb, read from the `--ui-segmented-*`
 * tokens. `hideLabel` keeps the legend for screen readers only; `optional`
 * is the app's word ("Optional") shown after it.
 */
export function SegmentedControl(props: {
    readonly label: string
    readonly name: string
    readonly value: string | undefined
    readonly options: readonly ChoiceOption[]
    readonly asideOptions?: readonly ChoiceOption[]
    /** `chips` (the default) or one `track` with a thumb on the choice. */
    readonly variant?: 'chips' | 'track'
    /** Keeps the legend for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field, shown after the label. */
    readonly optional?: string
    readonly disabled?: boolean
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    readonly onChange?: (value: string) => void
}): SolidElement {
    const all = () => [...props.options, ...(props.asideOptions ?? [])]
    const focusValue = () =>
        all().some((option) => option.value === props.value)
            ? props.value
            : props.options[0]?.value
    const radio = (option: () => ChoiceOption) => (
        <input
            type="radio"
            name={props.name}
            value={option().value}
            checked={option().value === props.value}
            data-focus-id={
                option().value === focusValue() ? props.focusId : undefined
            }
            onChange={(e) => props.onChange?.(e.currentTarget.value)}
        />
    )
    const segments = () => (
        <For each={props.options} keyed={byValue}>
            {(option) => (
                <label class="ui-segmented-option">
                    {radio(option)}
                    <span>{option().label}</span>
                </label>
            )}
        </For>
    )
    return (
        <fieldset
            class={
                props.variant === 'track'
                    ? 'ui-segmented ui-segmented--track'
                    : 'ui-segmented'
            }
            disabled={props.disabled}
            data-testid={props.testId}
        >
            <FieldLegend
                label={props.label}
                hideLabel={props.hideLabel}
                optional={props.optional}
            />
            <Show when={props.variant === 'track'} fallback={segments()}>
                <div class="ui-segmented-track">{segments()}</div>
            </Show>
            <Show when={props.asideOptions}>
                {(aside) => (
                    <div class="ui-segmented-aside">
                        <For each={aside()} keyed={byValue}>
                            {(option) => (
                                <label class="ui-segmented-option ui-segmented-option--aside">
                                    {radio(option)}
                                    <span>{option().label}</span>
                                </label>
                            )}
                        </For>
                    </div>
                )}
            </Show>
        </fieldset>
    )
}

/** How many decimal places a number is written with (`0.25` has 2). */
const decimals = (n: number): number => {
    const [digits = '', exponent] = String(n).split('e-')
    const fraction = digits.split('.')[1]?.length ?? 0
    return fraction + (exponent === undefined ? 0 : Number(exponent))
}

/**
 * The slider's value one step up or down, kept within `min`..`max` and
 * rounded to the inputs' own decimal places, so `0.2 + 0.1` is `0.3`.
 */
const stepValue = ({
    value,
    direction,
    step,
    min,
    max,
}: {
    value: number
    direction: 1 | -1
    step: number
    min: number
    max: number
}): number => {
    const places = Math.min(
        100,
        Math.max(decimals(value), decimals(step), decimals(min))
    )
    const next = Number((value + direction * step).toFixed(places))
    return clamp({ value: next, min, max })
}

/**
 * A labelled native `<input type="range">`. Posted under `name` with JS
 * off; with JS, `onInput` gets each new value, and arrow keys step the
 * model's value by `step` within `min`..`max` (without `onInput`, the
 * browser steps it). An arrow key sends the new value, like a drag or a
 * typed value on a native input does; the drag parts (`PointerDrag`,
 * `ChartHandle`) send a step delta instead, since the model owns their
 * value. Pair it with a `NumberField` where exact values matter.
 */
export function Slider(props: {
    readonly label: string
    readonly name: string
    readonly value: number
    readonly min: number
    readonly max: number
    readonly step?: number
    readonly disabled?: boolean
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    readonly onInput?: (value: number) => void
}): SolidElement {
    return (
        <label class="ui-field">
            <span class="ui-field-label">{props.label}</span>
            <input
                class="ui-slider"
                type="range"
                name={props.name}
                min={String(props.min)}
                max={String(props.max)}
                step={String(props.step ?? 1)}
                value={String(props.value)}
                disabled={props.disabled}
                data-testid={props.testId}
                data-focus-id={props.focusId}
                onInput={(e) => props.onInput?.(Number(e.currentTarget.value))}
                onKeyDown={(e) => {
                    const direction = STEP_KEYS[e.key]
                    const onInput = props.onInput
                    // Without `onInput`, the browser's own stepping moves it.
                    if (direction === undefined || onInput === undefined) {
                        return
                    }
                    e.preventDefault()
                    onInput(
                        stepValue({
                            value: props.value,
                            direction,
                            step: props.step ?? 1,
                            min: props.min,
                            max: props.max,
                        })
                    )
                }}
            />
        </label>
    )
}

/**
 * A labelled native `<input type="number">` for exact values (beside a
 * `Slider`, say). Posted under `name` with JS off; with JS, `onInput` gets
 * each new value (nothing while the field is empty or not a number).
 */
export function NumberField(props: {
    readonly label: string
    readonly name: string
    readonly value: number
    readonly min?: number
    readonly max?: number
    readonly step?: number
    readonly disabled?: boolean
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    readonly onInput?: (value: number) => void
}): SolidElement {
    return (
        <label class="ui-field">
            <span class="ui-field-label">{props.label}</span>
            <input
                class="ui-input"
                type="number"
                name={props.name}
                value={String(props.value)}
                min={props.min === undefined ? undefined : String(props.min)}
                max={props.max === undefined ? undefined : String(props.max)}
                step={props.step === undefined ? undefined : String(props.step)}
                disabled={props.disabled}
                data-testid={props.testId}
                data-focus-id={props.focusId}
                onInput={(e) => {
                    const value = exactNumber({ raw: e.currentTarget.value })
                    if (value !== undefined) props.onInput?.(value)
                }}
            />
        </label>
    )
}
