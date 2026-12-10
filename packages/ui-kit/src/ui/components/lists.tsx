/** @jsxImportSource @solidjs/web */

import { For, Show, type Element as SolidElement } from 'solid-js'

import { Stack } from './layout.tsx'
import type { Selection } from './navigation.tsx'
import { Text } from './text.tsx'

import { byId, liveView } from '../list-keys.ts'

/** A `List`'s marker style: `bullet` (`<ul>`, the default) or `numbered` (`<ol>`). */
export type ListVariant = 'bullet' | 'numbered'

/**
 * A semantic bulleted or numbered list (`<ul>` or `<ol>`), reading
 * `--ui-list-gap`, `--ui-list-indent`, `--ui-list-marker-color` and
 * `--ui-list-marker-weight`. Populate it with `<ListItem>`.
 */
export function List(props: {
    readonly variant?: ListVariant
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <Show
            when={props.variant === 'numbered'}
            fallback={
                <ul class="ui-list ui-list--bullet" data-testid={props.testId}>
                    {props.children}
                </ul>
            }
        >
            <ol class="ui-list ui-list--numbered" data-testid={props.testId}>
                {props.children}
            </ol>
        </Show>
    )
}

/** One item inside a `List`. */
export function ListItem(props: {
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <li class="ui-list-item" data-testid={props.testId}>
            {props.children}
        </li>
    )
}

export interface DataTableColumn<Row> {
    readonly key: string
    readonly label: string
    readonly render: (row: Row) => SolidElement
}

/**
 * Table with stable row identity: rows are keyed by `rowKey`, so a rebuilt
 * `rows` array (fresh objects) updates each kept row in place. Each column's
 * `render` runs once per row with a live view of the row (read fields where
 * used; never destructure).
 */
export function DataTable<Row extends object>(props: {
    readonly columns: readonly DataTableColumn<Row>[]
    readonly rows: readonly Row[]
    /** Stable id of a row (e.g. `(row) => row.id`). */
    readonly rowKey: (row: Row) => string | number
    readonly emptyLabel?: string
}): SolidElement {
    return (
        <div class="ui-table-wrap">
            <table class="ui-table">
                <thead>
                    <tr>
                        <For each={props.columns} keyed={(col) => col.key}>
                            {(col) => <th>{col().label}</th>}
                        </For>
                    </tr>
                </thead>
                <tbody>
                    <For
                        each={props.rows}
                        keyed={(row) => props.rowKey(row)}
                        fallback={
                            <tr>
                                <td colspan={props.columns.length}>
                                    {props.emptyLabel ?? 'No rows'}
                                </td>
                            </tr>
                        }
                    >
                        {(row) => {
                            const view = liveView(row)
                            return (
                                <tr>
                                    <For
                                        each={props.columns}
                                        keyed={(col) => col.key}
                                    >
                                        {(col) => <td>{col().render(view)}</td>}
                                    </For>
                                </tr>
                            )
                        }}
                    </For>
                </tbody>
            </table>
        </div>
    )
}

export function StatTile(props: {
    readonly label: string
    readonly value: string | number
    readonly hint?: string
}): SolidElement {
    return (
        <div class="ui-stat">
            <span class="ui-stat-label">{props.label}</span>
            <span class="ui-stat-value">{props.value}</span>
            <Show when={props.hint}>
                {(h) => <span class="ui-stat-hint">{h()}</span>}
            </Show>
        </div>
    )
}

export interface BarChartItem {
    /** Stable id: a bar is kept (and animates) while its id stays. */
    readonly id: string
    readonly label: string
    readonly value: number
    /** Scales this bar instead of the chart's `max` (falls back to chart `max` when `<= 0`). */
    readonly max?: number
    readonly unit?: string
    /**
     * The value as shown, formatted by the app ("45 / 255"); `value` and
     * `unit` when omitted. `value` still sizes the bar.
     */
    readonly valueText?: string
}

/** A `BarChart` look: `bars` (the default) or `stat`. */
export type BarChartVariant = 'bars' | 'stat'

/** Props for `BarChart`: `stackBelow` is narrowed to `variant="stat"`. */
export type BarChartProps = {
    readonly items: readonly BarChartItem[]
    readonly max?: number
} & (
    | {
          readonly variant: 'stat'
          /** Container width below which a stat row stacks label+value above the bar (`xs` by default; `none` keeps one line). */
          readonly stackBelow?: 'xs' | 'none'
      }
    | {
          readonly variant?: 'bars'
          readonly stackBelow?: undefined
      }
)

/**
 * Labelled bars, each scaled to `item.max` (when positive) or the chart's
 * `max` (the largest value when omitted), clamped to 100%. `variant="stat"`
 * draws stat rows (label, bar, the app's `valueText` such as "45 / 255"),
 * whose label and value share a line above the bar in a narrow (`xs`)
 * container unless `stackBelow="none"`. Bars read `--ui-bar-fill`,
 * `--ui-bar-track` and `--ui-bar-height`; labels `--ui-bar-label-width`.
 */
export function BarChart(props: BarChartProps): SolidElement {
    const maxVal = () => {
        if (props.max !== undefined && props.max > 0) return props.max
        let hi = 1
        for (const item of props.items) {
            if (item.value > hi) hi = item.value
        }
        return hi
    }
    const barWidth = (item: BarChartItem) => {
        const cap = item.max !== undefined && item.max > 0 ? item.max : maxVal()
        return Math.min(100, Math.max(4, Math.round((item.value / cap) * 100)))
    }

    return (
        <div
            class={[
                'ui-bar-list',
                {
                    'ui-bar-list--stat': props.variant === 'stat',
                    'ui-bar-list--no-stack':
                        props.variant === 'stat' && props.stackBelow === 'none',
                },
            ]}
        >
            <For each={props.items} keyed={byId}>
                {(item) => (
                    <div class="ui-bar-row">
                        <span>{item().label}</span>
                        <svg
                            class="ui-bar-track"
                            viewBox="0 0 100 12"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                        >
                            <rect
                                class="ui-bar-fill"
                                x={0}
                                y={0}
                                height={12}
                                width={barWidth(item())}
                            />
                        </svg>
                        <span class="ui-bar-value">
                            {item().valueText ??
                                `${item().value}${item().unit ?? ''}`}
                        </span>
                    </div>
                )}
            </For>
        </div>
    )
}

export interface FeedbackListItem {
    /** Stable id; the entry is mounted once per id. */
    readonly id: string
    readonly location: string
    readonly text: string
}

/**
 * List of `// FEEDBACK:` comments, keyed by `id`. With `onSelect`, every
 * entry is a button that calls `onSelect(item)`.
 */
export function FeedbackList<Item extends FeedbackListItem>(props: {
    readonly items: readonly Item[]
    readonly onSelect?: (item: Item) => void
    readonly emptyLabel?: string
}): SolidElement {
    return (
        <Stack gap="xs">
            <For
                each={props.items}
                keyed={byId}
                fallback={
                    <Text variant="subtle">
                        {props.emptyLabel ?? 'No // FEEDBACK: comments yet.'}
                    </Text>
                }
            >
                {(item) => (
                    <Show
                        when={props.onSelect}
                        keyed
                        fallback={
                            <div class="ui-feedback-item">
                                <span class="ui-feedback-item-meta">
                                    {item().location}
                                </span>
                                <span class="ui-feedback-item-text">
                                    {item().text}
                                </span>
                            </div>
                        }
                    >
                        {(select) => (
                            <button
                                type="button"
                                class="ui-feedback-item ui-feedback-item--clickable"
                                onClick={() => select(item())}
                            >
                                <span class="ui-feedback-item-meta">
                                    {item().location}
                                </span>
                                <span class="ui-feedback-item-text">
                                    {item().text}
                                </span>
                            </button>
                        )}
                    </Show>
                )}
            </For>
        </Stack>
    )
}

export interface StepStripItem {
    /** Stable id; the pill is mounted once per id. */
    readonly id: string
    readonly label: string
    readonly active: Selection
    readonly feedbackCount?: number
    readonly testId?: string
}

/**
 * Row of step pills, keyed by `id`: a rebuilt `items` array (fresh objects
 * from a selector on every step change or snippet edit) updates the kept
 * pills in place. A click calls `onSelect(item)`.
 */
export function StepStrip<Item extends StepStripItem>(props: {
    readonly items: readonly Item[]
    readonly onSelect: (item: Item) => void
}): SolidElement {
    const count = (item: Item) => item.feedbackCount ?? 0
    return (
        <div
            class="ui-step-strip"
            role="navigation"
            aria-label="Architecture steps"
        >
            <For each={props.items} keyed={byId}>
                {(item) => (
                    <button
                        type="button"
                        data-testid={item().testId ?? `step-${item().id}`}
                        aria-current={
                            item().active === 'Active' ? 'step' : undefined
                        }
                        class={[
                            'ui-step-pill',
                            {
                                'ui-step-pill--active':
                                    item().active === 'Active',
                                'ui-step-pill--feedback':
                                    item().active === 'Inactive' &&
                                    count(item()) > 0,
                            },
                        ]}
                        onClick={() => props.onSelect(item())}
                    >
                        <span>{item().label}</span>
                        <Show when={count(item()) > 0}>
                            <span class="ui-step-pill-count">
                                {item().feedbackCount}
                            </span>
                        </Show>
                    </button>
                )}
            </For>
        </div>
    )
}
