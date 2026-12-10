/** @jsxImportSource @solidjs/web */

import { For, Show, type Element as SolidElement } from 'solid-js'

import type { Selection } from './navigation.tsx'
import { isPlainClick } from './plain-click.ts'
import { Icon, isIconName, type IconName } from './static.tsx'
import { Badge, type BadgeTone, type BadgeVariant } from './text.tsx'

import { byId } from '../list-keys.ts'

/** An icon slot: one of the kit's `IconName`s, or an element of the app's own. */
export type NavIcon = IconName | SolidElement

/** Draws a `NavIcon`: a kit `Icon` by name, or the app's element as it is. */
function NavIconMark(props: { readonly icon: NavIcon }): SolidElement {
    return (
        <span class="ui-nav-icon" aria-hidden="true">
            <Show
                when={isIconName(props.icon) ? props.icon : undefined}
                fallback={props.icon}
            >
                {(name) => <Icon name={name()} />}
            </Show>
        </span>
    )
}

/** A plain left click calls `handler(item)`; modified clicks keep the browser's default. */
function plainClick<Item>(
    handler: ((item: Item) => void) | undefined,
    item: () => Item
): ((e: MouseEvent) => void) | undefined {
    if (!handler) return undefined
    return (e) => {
        if (!isPlainClick(e)) return
        e.preventDefault()
        handler(item())
    }
}

export interface TabBarItem {
    /** Stable id; the link is mounted once per id. */
    readonly id: string
    readonly href: string
    /** A short label (about 12 characters); a longer one is cut with an ellipsis. */
    readonly label: string
    readonly icon: NavIcon
    readonly active: Selection
    /** A small count or word on the icon ("3"); the link is named "label badge" ("Trade 2"). */
    readonly badge?: string
    readonly testId?: string
}

/** A `TabBar` look: `plain` (the default) or `pill` (the active icon on a soft fill). */
export type TabBarVariant = 'plain' | 'pill'

/**
 * A phone app's bottom tab bar: real links, each an icon over a short
 * label, the active one `aria-current="page"`. Fixed to the bottom above the
 * safe-area inset; it renders an in-flow spacer of the same height, so the
 * page's last content is never under it, with no JS. One per page, outside
 * the page's islands (its `view-transition-name` is `ui-tab-bar`).
 */
export function TabBar<Item extends TabBarItem>(props: {
    readonly label: string
    readonly items: readonly Item[]
    readonly variant?: TabBarVariant
    /** Client-side handler for a plain click; omit it for plain links (full page load). */
    readonly onSelect?: (item: Item) => void
}): SolidElement {
    return (
        <>
            <div class="ui-tab-bar-spacer" aria-hidden="true" />
            <nav
                class={[
                    'ui-tab-bar',
                    { 'ui-tab-bar--pill': props.variant === 'pill' },
                ]}
                aria-label={props.label}
            >
                <For each={props.items} keyed={byId}>
                    {(item) => (
                        <a
                            href={item().href}
                            data-testid={item().testId}
                            aria-label={
                                item().badge
                                    ? `${item().label} ${item().badge}`
                                    : undefined
                            }
                            aria-current={
                                item().active === 'Active' ? 'page' : undefined
                            }
                            class={[
                                'ui-tab-bar-item',
                                {
                                    'ui-tab-bar-item--active':
                                        item().active === 'Active',
                                },
                            ]}
                            onClick={plainClick(props.onSelect, item)}
                        >
                            <NavIconMark icon={item().icon} />
                            <span class="ui-tab-bar-label">{item().label}</span>
                            <Show when={item().badge}>
                                {(badge) => (
                                    <span class="ui-tab-bar-badge">
                                        {badge()}
                                    </span>
                                )}
                            </Show>
                        </a>
                    )}
                </For>
            </nav>
        </>
    )
}

interface LinkListItemBase {
    /** Stable id; the row is mounted once per id. */
    readonly id: string
    readonly label: string
    readonly icon?: NavIcon
    /** A quieter line under the label (beside it in a wide container). */
    readonly hint?: string
    /** A `Badge` before the chevron ("Update", tone `danger`). */
    readonly badge?: {
        readonly label: string
        readonly tone?: BadgeTone
        readonly variant?: BadgeVariant
    }
    readonly testId?: string
}

/** A linked row in a `LinkList`: draws an `<a>` with an optional chevron. */
export interface LinkedLinkListItem extends LinkListItemBase {
    readonly href: string
    /** `chevron` (the default) or `none`, for a row with nothing after it. */
    readonly trailing?: 'chevron' | 'none'
}

/** A plain (non-link) row in a `LinkList`: draws no link, no chevron and no hover. */
export interface PlainLinkListItem extends LinkListItemBase {
    readonly href?: undefined
    readonly trailing?: undefined
}

export type LinkListItem = LinkedLinkListItem | PlainLinkListItem

/** A `LinkList` look: `inset` (the default, rows in a box) or `plain` (rows on the page). */
export type LinkListVariant = 'inset' | 'plain'

function isLinkedRow<Item extends LinkListItem>(
    item: Item
): item is Extract<Item, LinkedLinkListItem> {
    return item.href !== undefined
}

function asLinkedRow<Item extends LinkListItem>(
    item: Item
): Extract<Item, LinkedLinkListItem> | undefined {
    return isLinkedRow(item) ? item : undefined
}

/**
 * A list of rows (a "More" menu, settings page, or mixed link/plain rows):
 * rows with `href` render as links with an optional chevron (`trailing: 'none'`
 * drops it); rows without `href` render as plain rows with no chevron and no
 * hover. When every row is plain, the outer `<nav>` is omitted in favour of a
 * plain wrapper and a labelled `<ul>`.
 *
 * @example
 * ```tsx
 * <LinkList label="More" items={[
 *   { id: 'game', href: '/game', label: 'Game', badge: { label: 'Update', tone: 'danger' } },
 *   { id: 'version', label: 'Version 1.2', hint: 'Up to date' },
 * ]} />
 * ```
 */
export function LinkList<Item extends LinkListItem>(props: {
    readonly label: string
    readonly items: readonly Item[]
    readonly variant?: LinkListVariant
    /** Client-side handler for a plain click on a linked row; omit it for plain links (full page load). */
    readonly onNavigate?: (item: Extract<Item, LinkedLinkListItem>) => void
}): SolidElement {
    const hasLinks = () => props.items.some((item) => item.href !== undefined)
    const classes = () => [
        'ui-link-list',
        { 'ui-link-list--plain': props.variant === 'plain' },
    ]
    const rowBody = (item: () => Item) => (
        <>
            <Show when={item().icon}>
                {(icon) => <NavIconMark icon={icon()} />}
            </Show>
            <span class="ui-link-list-text">
                <span class="ui-link-list-label">{item().label}</span>
                <Show when={item().hint}>
                    {(hint) => <span class="ui-link-list-hint">{hint()}</span>}
                </Show>
            </span>
            <Show when={item().badge}>
                {(badge) => (
                    <Badge tone={badge().tone} variant={badge().variant}>
                        {badge().label}
                    </Badge>
                )}
            </Show>
        </>
    )
    const list = (labelled: boolean) => (
        <ul
            class="ui-link-list-rows"
            aria-label={labelled ? props.label : undefined}
        >
            <For each={props.items} keyed={byId}>
                {(item) => (
                    <li>
                        <Show
                            when={asLinkedRow(item())}
                            fallback={
                                <div
                                    data-testid={item().testId}
                                    class="ui-link-list-row"
                                >
                                    {rowBody(item)}
                                </div>
                            }
                        >
                            {(linked) => (
                                <a
                                    href={linked().href}
                                    data-testid={linked().testId}
                                    class="ui-link-list-row"
                                    onClick={plainClick(
                                        props.onNavigate,
                                        linked
                                    )}
                                >
                                    {rowBody(item)}
                                    <Show when={linked().trailing !== 'none'}>
                                        <span class="ui-link-list-chevron">
                                            <Icon name="chevron-right" />
                                        </span>
                                    </Show>
                                </a>
                            )}
                        </Show>
                    </li>
                )}
            </For>
        </ul>
    )
    return (
        <Show
            when={hasLinks()}
            fallback={<div class={classes()}>{list(true)}</div>}
        >
            <nav class={classes()} aria-label={props.label}>
                {list(false)}
            </nav>
        </Show>
    )
}
