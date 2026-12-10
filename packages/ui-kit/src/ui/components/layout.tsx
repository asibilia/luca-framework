/** @jsxImportSource @solidjs/web */

// The kit's styles ride with the components (not the `ui/index.ts`
// barrel, which bundlers skip as side-effect free).
import '../styles.css'
import { getRequestEvent } from '@solidjs/web'
import {
    createEffect,
    createSignal,
    Show,
    type Element as SolidElement,
} from 'solid-js'

import { isPlainClick } from './plain-click.ts'
import { Icon } from './static.tsx'

import { requestNotFoundPage } from '../../runtime/not-found-page.ts'
import { requestTheme } from '../../runtime/request-theme.ts'

export type Tone =
    | 'neutral'
    | 'info'
    | 'success'
    | 'warning'
    | 'danger'
    | 'violet'

/**
 * The HTML document. Title, description, canonical, Open Graph and JSON-LD
 * come from the route table's `head` (the kit renders them with Solid's
 * `useHead`, spliced in before `</head>`), so the shell has none of its own.
 * The visitor's `ui_theme` cookie becomes `data-theme` on `html`; with no
 * choice (or no request: a prerendered page) the system setting decides.
 * A route guard's NotFound answer for a matched path becomes
 * `data-ui-not-found`, so the browser's `currentUrl()` sees the NotFound
 * route like the server did.
 */
export function DocumentShell(props: {
    /** `<html lang>` (the site's `lang`). */
    readonly lang: string
    /**
     * Scripts for the `<head>`: the kit's `<IslandScripts>` (hydration
     * bootstrap + island client entry; removed from pages without islands).
     */
    readonly head?: SolidElement
    readonly children: SolidElement
}): SolidElement {
    const event = getRequestEvent()
    return (
        <html
            lang={props.lang}
            data-theme={requestTheme({ event })}
            data-ui-not-found={requestNotFoundPage({ event })}
        >
            <head>
                <meta charset="utf-8" />
                <meta
                    name="viewport"
                    content="width=device-width, initial-scale=1"
                />
                <link rel="icon" href="/favicon.ico" sizes="any" />
                {props.head}
            </head>
            <body>{props.children}</body>
        </html>
    )
}

export function Page(props: { readonly children: SolidElement }): SolidElement {
    return <main class="ui-page">{props.children}</main>
}

/** A page head's back link: drawn above everything with `chevron-left`. */
export type HeaderBack = { readonly href: string; readonly label: string }

/**
 * The page head. `variant="card"` (the default) is today's panel;
 * `variant="plain"` sits on the page with no box. `size="display"` draws the
 * title with the `--ui-header-display-*` tokens. An optional `back` link and
 * `eyebrow` line sit above the title, which stays the page's `<h1>`;
 * `subtitle` is the lede. A plain left click on `back` calls `onBack`.
 */
export function Header(props: {
    readonly title: string
    readonly subtitle?: string
    readonly badges?: SolidElement
    readonly actions?: SolidElement
    readonly variant?: 'card' | 'plain'
    readonly size?: 'md' | 'display'
    readonly eyebrow?: string
    readonly back?: HeaderBack
    readonly onBack?: () => void
}): SolidElement {
    return (
        <header
            class={[
                'ui-header',
                { 'ui-header--plain': props.variant === 'plain' },
            ]}
        >
            <div class="ui-header-main">
                <Show when={props.back}>
                    {(back) => (
                        <a
                            class="ui-header-back"
                            href={back().href}
                            onClick={(e) => {
                                const onBack = props.onBack
                                if (!onBack || !isPlainClick(e)) return
                                e.preventDefault()
                                onBack()
                            }}
                        >
                            <Icon name="chevron-left" />
                            <span>{back().label}</span>
                        </a>
                    )}
                </Show>
                <Show when={props.eyebrow}>
                    {(text) => <p class="ui-header-eyebrow">{text()}</p>}
                </Show>
                <h1
                    class={[
                        'ui-heading ui-heading--1',
                        {
                            'ui-header-title--display':
                                props.size === 'display',
                        },
                    ]}
                >
                    {props.title}
                </h1>
                <Show when={props.subtitle}>
                    {(sub) => (
                        <p
                            class={[
                                'ui-text ui-text--muted',
                                { 'ui-header-lede': props.size === 'display' },
                            ]}
                        >
                            {sub()}
                        </p>
                    )}
                </Show>
                <Show when={props.badges}>
                    {(b) => <div class="ui-header-meta">{b()}</div>}
                </Show>
            </div>
            <Show when={props.actions}>
                {(a) => <div class="ui-header-meta">{a()}</div>}
            </Show>
        </header>
    )
}

export function Stack(props: {
    readonly direction?: 'column' | 'row'
    readonly gap?: 'xs' | 'sm' | 'md' | 'lg'
    readonly align?: 'start' | 'center' | 'stretch'
    readonly justify?: 'start' | 'between' | 'end'
    readonly children: SolidElement
}): SolidElement {
    return (
        <div
            class={[
                'ui-stack',
                {
                    'ui-stack--row': props.direction === 'row',
                    'ui-stack--gap-xs': props.gap === 'xs',
                    'ui-stack--gap-sm': !props.gap || props.gap === 'sm',
                    'ui-stack--gap-md': props.gap === 'md',
                    'ui-stack--gap-lg': props.gap === 'lg',
                    'ui-stack--align-start': props.align === 'start',
                    'ui-stack--align-center': props.align === 'center',
                    'ui-stack--align-stretch': props.align === 'stretch',
                    'ui-stack--justify-between': props.justify === 'between',
                    'ui-stack--justify-end': props.justify === 'end',
                },
            ]}
        >
            {props.children}
        </div>
    )
}

export function Grid(props: {
    readonly columns: 2 | 3 | 4 | 'planner' | 'arch'
    readonly children: SolidElement
}): SolidElement {
    return (
        <div
            class={[
                'ui-grid',
                {
                    'ui-grid--cols-2': props.columns === 2,
                    'ui-grid--cols-3': props.columns === 3,
                    'ui-grid--cols-4': props.columns === 4,
                    'ui-grid--cols-planner': props.columns === 'planner',
                    'ui-grid--cols-arch': props.columns === 'arch',
                },
            ]}
        >
            {props.children}
        </div>
    )
}

export function Section(props: {
    readonly title: string
    readonly description?: string
    readonly badge?: SolidElement
    readonly children: SolidElement
}): SolidElement {
    return (
        <section class="ui-section">
            <div class="ui-section-head">
                <div class="ui-stack ui-stack--gap-xs">
                    <h2 class="ui-heading ui-heading--2">{props.title}</h2>
                    <Show when={props.description}>
                        {(d) => <p class="ui-text ui-text--subtle">{d()}</p>}
                    </Show>
                </div>
                <Show when={props.badge}>{(b) => <>{b()}</>}</Show>
            </div>
            {props.children}
        </section>
    )
}

export function Card(props: {
    readonly title?: string
    readonly badge?: SolidElement
    readonly tone?: 'default' | 'accent' | 'success' | 'danger' | 'violet'
    readonly pulseKey?: string | number
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    const [pulsing, setPulsing] = createSignal(false)

    createEffect(
        () => props.pulseKey,
        (key) => {
            if (key === undefined) return
            setPulsing(true)
            const timer = setTimeout(() => setPulsing(false), 760)
            return () => clearTimeout(timer)
        },
        { defer: true }
    )

    return (
        <article
            data-testid={props.testId}
            class={[
                'ui-card',
                {
                    'ui-card--accent': props.tone === 'accent',
                    'ui-card--success': props.tone === 'success',
                    'ui-card--danger': props.tone === 'danger',
                    'ui-card--violet': props.tone === 'violet',
                    'ui-card--pulse': pulsing(),
                },
            ]}
        >
            <Show when={props.title || props.badge}>
                <div class="ui-card-head">
                    <Show when={props.title}>
                        {(t) => <h3 class="ui-heading ui-heading--3">{t()}</h3>}
                    </Show>
                    <Show when={props.badge}>{(b) => <>{b()}</>}</Show>
                </div>
            </Show>
            {props.children}
        </article>
    )
}

export function Divider(): SolidElement {
    return <hr class="ui-divider" />
}

export function Spacer(props: { readonly size?: 'md' | 'lg' }): SolidElement {
    return (
        <div
            class={{
                'ui-spacer--md': !props.size || props.size === 'md',
                'ui-spacer--lg': props.size === 'lg',
            }}
            aria-hidden="true"
        />
    )
}

/**
 * The area live cursors are drawn over (`position: relative`): put the
 * kit's cursors island (`@alecsibilia/ui-kit/live/cursors`) inside it. Static HTML;
 * without JS it is just a wrapper.
 */
export function CursorSurface(props: {
    readonly children: SolidElement
}): SolidElement {
    return (
        <div class="ui-cursor-surface" data-live-cursors-surface="">
            {props.children}
        </div>
    )
}

export function StickyAside(props: {
    readonly children: SolidElement
}): SolidElement {
    return <aside class="ui-sticky-col">{props.children}</aside>
}

export function StickyBottomBar(props: {
    readonly left?: SolidElement
    readonly center?: SolidElement
    readonly right?: SolidElement
    readonly testId?: string
}): SolidElement {
    return (
        <div class="ui-bottom-bar" data-testid={props.testId}>
            <div class="ui-bottom-bar-group">{props.left}</div>
            <div class="ui-bottom-bar-group">{props.center}</div>
            <div class="ui-bottom-bar-group">{props.right}</div>
        </div>
    )
}
