/** @jsxImportSource @solidjs/web */

import { For, Show, type Element as SolidElement } from 'solid-js'

import { FieldLegend } from './field-label.tsx'

/** One tile of a `ChoiceTiles`: its value, name, and a line of description. */
export interface ChoiceTileOption {
    readonly value: string
    readonly label: string
    readonly description?: string
    /** `full` spans the whole row (a "None" tile under a grid of looks). */
    readonly span?: 'full'
}

const byValue = (option: ChoiceTileOption) => option.value

/**
 * A radio group of tiles, each a picture, a name and a line of description:
 * native radios in a `<fieldset>` named by its `<legend>`, so it posts
 * under `name` with JS off. The checked tile is drawn by `:checked`, not by
 * JS. Tiles are keyed by `value`.
 *
 * `media` draws a tile's picture from its option. Pass it in the island's
 * own JSX (`media={(option) => <LookPicture look={option.value} />}`): a
 * render prop can't cross an island's props, which are serialized. Inside a
 * kit `Form`, use `FormChoiceTiles` from `/view`, which reads the form's
 * no-JS value and field error.
 *
 * @example
 * ```tsx
 * <ChoiceTiles label="Pick a look" name="look" value={vote().look} columns={3}
 *   options={lookOptions(vote())} media={(option) => <LookPicture id={option.value} />}
 *   onChange={(look) => send({ _tag: "LookPicked", look })} />
 * ```
 */
export function ChoiceTiles(props: {
    readonly label: string
    readonly name: string
    readonly value: string | undefined
    readonly options: readonly ChoiceTileOption[]
    readonly media?: (option: ChoiceTileOption) => SolidElement
    /** Tiles per row (2 by default); one column in a container under the `2xs` breakpoint (20rem). */
    readonly columns?: 2 | 3
    /** Keeps the legend for screen readers only. */
    readonly hideLabel?: boolean
    /** The app's word for an optional field ("Optional"), after the label. */
    readonly optional?: string
    readonly required?: boolean
    readonly disabled?: boolean
    /** A field error under the tiles (`role="alert"`). */
    readonly error?: string
    readonly testId?: string
    readonly onChange?: (value: string) => void
}): SolidElement {
    const errorId = () => `${props.name}-tiles-error`
    /** The id of a tile's name or description, which its radio points to. */
    const idOf = (option: ChoiceTileOption, part: string) =>
        `${props.name}-tile-${option.value.replace(/[^A-Za-z0-9_-]/g, '-')}-${part}`
    return (
        <fieldset
            class={[
                'ui-choice-tiles',
                { 'ui-choice-tiles--invalid': props.error !== undefined },
            ]}
            disabled={props.disabled}
            data-testid={props.testId}
            aria-describedby={props.error === undefined ? undefined : errorId()}
        >
            <FieldLegend
                label={props.label}
                hideLabel={props.hideLabel}
                optional={props.optional}
            />
            <div
                class={[
                    'ui-choice-tiles-grid',
                    { 'ui-choice-tiles-grid--3': props.columns === 3 },
                ]}
            >
                <For each={props.options} keyed={byValue}>
                    {(option) => (
                        <label
                            class={[
                                'ui-choice-tile',
                                {
                                    'ui-choice-tile--full':
                                        option().span === 'full',
                                },
                            ]}
                        >
                            <input
                                class="ui-choice-tile-input"
                                type="radio"
                                name={props.name}
                                value={option().value}
                                aria-labelledby={idOf(option(), 'label')}
                                aria-describedby={
                                    option().description === undefined
                                        ? undefined
                                        : idOf(option(), 'description')
                                }
                                required={props.required}
                                checked={option().value === props.value}
                                onChange={(e) =>
                                    props.onChange?.(e.currentTarget.value)
                                }
                            />
                            <Show when={props.media}>
                                {(media) => (
                                    <span
                                        class="ui-choice-tile-media"
                                        aria-hidden="true"
                                    >
                                        {media()(option())}
                                    </span>
                                )}
                            </Show>
                            <span
                                class="ui-choice-tile-label"
                                id={idOf(option(), 'label')}
                            >
                                {option().label}
                            </span>
                            <Show when={option().description}>
                                {(description) => (
                                    <span
                                        class="ui-choice-tile-description"
                                        id={idOf(option(), 'description')}
                                    >
                                        {description()}
                                    </span>
                                )}
                            </Show>
                        </label>
                    )}
                </For>
            </div>
            <Show when={props.error}>
                {(error) => (
                    <p class="ui-field-error" role="alert" id={errorId()}>
                        {error()}
                    </p>
                )}
            </Show>
        </fieldset>
    )
}
