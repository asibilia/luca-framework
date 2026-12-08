/** @jsxImportSource @solidjs/web */

import { For, Show, type Element as SolidElement } from 'solid-js'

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
}): SolidElement {
    return (
        <nav class="ui-navbar" aria-label="Primary navigation">
            <div class="ui-navbar-brand">
                <span class="ui-navbar-title">{props.brand}</span>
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
}): SolidElement {
    return (
        <div class="ui-filterbar" role="group" aria-label="Layer filter">
            <For each={props.items} keyed={byId}>
                {(item) => (
                    <button
                        type="button"
                        data-testid={`filter-${item().id}`}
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

/** A plain left click (no modifier, main button): the app handles it; others keep the browser default. */
function isPlainClick(e: MouseEvent): boolean {
    return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
}

/**
 * An in-app link: a real `<a href>` (works without JS, opens in a new tab
 * with a modifier). A plain left click calls `onNavigate()` instead (send a
 * `Navigated` Message).
 */
export function Link(props: {
    readonly href: string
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
            class="ui-link"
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
    readonly href: string
    readonly label: string
    readonly active: Selection
    readonly testId?: string
}

/**
 * Tabs that are URLs (`?tab=stats`): each is a real link, so tabs work
 * without JS and survive reload / Back. A plain left click calls
 * `onSelect(item)` (send a `Navigated` Message with the tab's route).
 * `focusId` names the active tab (the first one when none is active).
 */
export function Tabs<Item extends TabItem>(props: {
    readonly label: string
    readonly items: readonly Item[]
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
    /** Client-side handler for a plain click; omit it for plain links (full page load). */
    readonly onSelect?: (item: Item) => void
}): SolidElement {
    const focusTab = () => {
        const active = props.items.find((item) => item.active === 'Active')
        return (active ?? props.items[0])?.id
    }
    return (
        <nav class="ui-tabs" aria-label={props.label}>
            <For each={props.items} keyed={byId}>
                {(item) => (
                    <a
                        href={item().href}
                        data-testid={item().testId}
                        data-focus-id={
                            item().id === focusTab() ? props.focusId : undefined
                        }
                        aria-current={
                            item().active === 'Active' ? 'page' : undefined
                        }
                        class={[
                            'ui-tab',
                            { 'ui-tab--active': item().active === 'Active' },
                        ]}
                        onClick={
                            props.onSelect
                                ? (e) => {
                                      if (!isPlainClick(e)) return
                                      e.preventDefault()
                                      props.onSelect?.(item())
                                  }
                                : undefined
                        }
                    >
                        {item().label}
                    </a>
                )}
            </For>
        </nav>
    )
}
