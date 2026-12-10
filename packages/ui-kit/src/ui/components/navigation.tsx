/** @jsxImportSource @solidjs/web */

import { For, Show, type Element as SolidElement } from 'solid-js'

import { isPlainClick } from './plain-click.ts'
import { Badge } from './text.tsx'

import { byId } from '../list-keys.ts'

/**
 * Whether an item (nav link, filter chip, step pill) is the selected one.
 * An enum, not a boolean (app models use no booleans).
 */
export type Selection = 'Active' | 'Inactive'

export interface NavLinkItem {
    /** Stable id; the link is mounted once per id. */
    readonly id: string
    readonly href: string
    readonly label: string
    readonly badge?: string
    readonly active: Selection
    readonly testId?: string
}

/**
 * A label and its count as two words ("Party 6"), for the item's
 * `aria-label`: a browser joins the label and the count's span with no
 * space ("Party6"). `undefined` when there is no count.
 */
function countedName(item: {
    readonly label: string
    readonly count?: number
}): string | undefined {
    return item.count === undefined ? undefined : `${item.label} ${item.count}`
}

/**
 * Primary navigation. Links are keyed by `id`, so a rebuilt `items` array
 * (e.g. a selector returning fresh objects on every route change) updates
 * the kept links in place. A plain left click calls `onNavigate(item)` (send
 * a `Navigated` Message); modified clicks keep the browser's default.
 */
export function NavBar<Item extends NavLinkItem>(props: {
    readonly brand: string
    readonly items: readonly Item[]
    /**
     * Client-side handler for a plain click. Omit it for plain links (a full
     * page load: the kit's navigation model, and what a static page needs).
     */
    readonly onNavigate?: (item: Item) => void
    readonly meta?: SolidElement
    /** A mark before the brand, such as an app component's SVG. */
    readonly logo?: SolidElement
    /** Makes the brand a link (home). */
    readonly brandHref?: string
    /** `panel` (the default) is a bordered, blurred panel; `bar` a full-width bar with a bottom border. */
    readonly variant?: 'panel' | 'bar'
}): SolidElement {
    return (
        <nav
            class={['ui-navbar', { 'ui-navbar--bar': props.variant === 'bar' }]}
            aria-label="Primary navigation"
        >
            <div class="ui-navbar-brand">
                <Show when={props.logo}>
                    {(logo) => <span class="ui-navbar-logo">{logo()}</span>}
                </Show>
                <Show
                    when={props.brandHref}
                    fallback={
                        <span class="ui-navbar-title">{props.brand}</span>
                    }
                >
                    {(href) => (
                        <a class="ui-navbar-title" href={href()}>
                            {props.brand}
                        </a>
                    )}
                </Show>
                <div class="ui-navbar-links">
                    <For each={props.items} keyed={byId}>
                        {(item) => (
                            <a
                                href={item().href}
                                data-testid={item().testId}
                                aria-current={
                                    item().active === 'Active'
                                        ? 'page'
                                        : undefined
                                }
                                class={[
                                    'ui-navlink',
                                    {
                                        'ui-navlink--active':
                                            item().active === 'Active',
                                    },
                                ]}
                                onClick={
                                    props.onNavigate
                                        ? (e) => {
                                              if (!isPlainClick(e)) return
                                              e.preventDefault()
                                              props.onNavigate?.(item())
                                          }
                                        : undefined
                                }
                            >
                                <span>{item().label}</span>
                                <Show when={item().badge}>
                                    {(b) => (
                                        <Badge
                                            tone={
                                                item().active === 'Active'
                                                    ? 'info'
                                                    : 'neutral'
                                            }
                                        >
                                            {b()}
                                        </Badge>
                                    )}
                                </Show>
                            </a>
                        )}
                    </For>
                </div>
            </div>
            <Show when={props.meta}>
                {(m) => <div class="ui-header-meta">{m()}</div>}
            </Show>
        </nav>
    )
}

export interface FilterChipItem {
    readonly id: string
    readonly label: string
    readonly count?: number
    readonly active: Selection
    readonly onSelect: () => void
}

export function FilterBar(props: {
    readonly items: readonly FilterChipItem[]
    /** The group's accessible name; "Layer filter" when omitted. */
    readonly label?: string
}): SolidElement {
    return (
        <div
            class="ui-filterbar"
            role="group"
            aria-label={props.label ?? 'Layer filter'}
        >
            <For each={props.items} keyed={byId}>
                {(item) => (
                    <button
                        type="button"
                        data-testid={`filter-${item().id}`}
                        aria-label={countedName(item())}
                        aria-pressed={
                            item().active === 'Active' ? 'true' : 'false'
                        }
                        class={[
                            'ui-filterchip',
                            {
                                'ui-filterchip--active':
                                    item().active === 'Active',
                            },
                        ]}
                        onClick={() => item().onSelect()}
                    >
                        <span>{item().label}</span>
                        <Show when={item().count !== undefined}>
                            <span class="ui-filterchip-count">
                                {item().count}
                            </span>
                        </Show>
                    </button>
                )}
            </For>
        </div>
    )
}

/**
 * An in-app link: a real `<a href>` (works without JS, opens in a new tab
 * with a modifier). A plain left click calls `onNavigate()` instead (send a
 * `Navigated` Message).
 *
 * `variant="plain"` wraps a whole row (an avatar, a name, a meta line): a
 * block that inherits its colour, with no underline, a hover fill and a
 * focus ring from the `--ui-link-plain-*` tokens.
 */
export function Link(props: {
    readonly href: string
    /** `default` (an accent, underlined link) or `plain` (a row). */
    readonly variant?: 'default' | 'plain'
    /** Client-side handler for a plain click; omit it for a plain link (full page load). */
    readonly onNavigate?: () => void
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <a
            href={props.href}
            data-testid={props.testId}
            data-focus-id={props.focusId}
            class={['ui-link', { 'ui-link--plain': props.variant === 'plain' }]}
            onClick={
                props.onNavigate
                    ? (e) => {
                          if (!isPlainClick(e)) return
                          e.preventDefault()
                          props.onNavigate?.()
                      }
                    : undefined
            }
        >
            {props.children}
        </a>
    )
}

export interface TabItem {
    /** Stable id; the tab is mounted once per id. */
    readonly id: string
    /**
     * The tab's URL. Without one the tab is unlinked (a chip whose count is
     * 0, with nothing to filter to): drawn in its place but not a link, not
     * focusable, and never the current one, whatever `active` says.
     */
    readonly href?: string
    readonly label: string
    readonly active: Selection
    readonly testId?: string
    /** A number shown after the label ("Invites 3", a chip's "Shinies 2"). */
    readonly count?: number
}

/** A `Tabs` look, each read from its `--ui-tabs-<variant>-*` tokens. */
export type TabsVariant = 'pill' | 'underline' | 'segmented' | 'chips'

/**
 * Tabs that are URLs (`?tab=stats`): each is a real link, so tabs work
 * without JS and survive reload / Back. A plain left click calls
 * `onSelect(item)` (send a `Navigated` Message with the tab's route).
 * `focusId` names the active tab (the first one when none is active).
 *
 * `variant` picks the look: `pill` (the default), `underline`, `segmented`
 * (a two- or three-way switch) or `chips` (filter links, `?show=shinies`,
 * with `count`s). `overflow="scroll"` keeps one row that scrolls sideways
 * inside itself, in the server's order; `wrap` (the default) wraps.
 *
 * An item with no `href` renders as `<a role="link" aria-disabled="true">`
 * with no `href` and no `tabindex` (`.ui-tab--unlinked`, no hover): it is
 * skipped by `onSelect` and by `focusId`, and its `active` is read as
 * `'Inactive'`.
 */
export function Tabs<Item extends TabItem>(props: {
    readonly label: string
    readonly items: readonly Item[]
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    /** Client-side handler for a plain click; omit it for plain links (full page load). */
    readonly onSelect?: (item: Item) => void
    readonly variant?: TabsVariant
    readonly overflow?: 'wrap' | 'scroll'
}): SolidElement {
    /** An unlinked tab is never the current one. */
    const current = (item: Item) =>
        item.href !== undefined && item.active === 'Active'
    const focusTab = () => {
        const linked = props.items.filter((item) => item.href !== undefined)
        const active = linked.find(current)
        return (active ?? linked[0])?.id
    }
    return (
        <nav
            class={[
                'ui-tabs',
                {
                    'ui-tabs--underline': props.variant === 'underline',
                    'ui-tabs--segmented': props.variant === 'segmented',
                    'ui-tabs--chips': props.variant === 'chips',
                    'ui-tabs--scroll': props.overflow === 'scroll',
                },
            ]}
            aria-label={props.label}
        >
            <For each={props.items} keyed={byId}>
                {(item) => (
                    <a
                        href={item().href}
                        role={item().href === undefined ? 'link' : undefined}
                        aria-disabled={
                            item().href === undefined ? 'true' : undefined
                        }
                        data-testid={item().testId}
                        data-focus-id={
                            item().id === focusTab() ? props.focusId : undefined
                        }
                        aria-current={current(item()) ? 'page' : undefined}
                        aria-label={countedName(item())}
                        class={[
                            'ui-tab',
                            {
                                'ui-tab--active': current(item()),
                                'ui-tab--unlinked': item().href === undefined,
                            },
                        ]}
                        onClick={
                            props.onSelect
                                ? (e) => {
                                      if (item().href === undefined) return
                                      if (!isPlainClick(e)) return
                                      e.preventDefault()
                                      props.onSelect?.(item())
                                  }
                                : undefined
                        }
                    >
                        {item().label}
                        <Show when={item().count !== undefined}>
                            <span class="ui-tab-count">{item().count}</span>
                        </Show>
                    </a>
                )}
            </For>
        </nav>
    )
}
