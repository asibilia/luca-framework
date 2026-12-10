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
 * `subtitle` is the lede. Optional `media` sits beside the eyebrow, title
 * and subtitle block (separated by `--ui-header-media-gap`); without `media`
 * the markup is unchanged. A plain left click on `back` calls `onBack`.
 */
export function Header(props: {
    readonly title: string
    readonly subtitle?: string
    readonly media?: SolidElement
    readonly badges?: SolidElement
    readonly actions?: SolidElement
    readonly variant?: 'card' | 'plain'
    readonly size?: 'md' | 'display'
    readonly eyebrow?: string
    readonly back?: HeaderBack
    readonly onBack?: () => void
}): SolidElement {
    const content = () => (
        <>
            <Show when={props.eyebrow}>
                {(text) => <p class="ui-header-eyebrow">{text()}</p>}
            </Show>
            <h1
                class={[
                    'ui-heading ui-heading--1',
                    {
                        'ui-header-title--display': props.size === 'display',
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
        </>
    )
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
                <Show when={props.media} fallback={content()}>
                    {(media) => (
                        <div class="ui-header-body">
                            <div class="ui-header-media">{media()}</div>
                            <div class="ui-header-main">{content()}</div>
                        </div>
                    )}
                </Show>
            </div>
            <Show when={props.actions}>
                {(a) => <div class="ui-header-meta">{a()}</div>}
            </Show>
        </header>
    )
}

/**
 * A container-width breakpoint (`docs/ui-kit-theme.md`, "Breakpoints"):
 * `xs` 22rem, `sm` 36rem, `md` 48rem, `lg` 60rem.
 */
export type Breakpoint = 'xs' | 'sm' | 'md' | 'lg'

/** The kit's spacing steps (`--ui-space-*`). */
export type Space = 'none' | '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'

/**
 * The kit's flex layout part: every row or column an app needs, with no
 * app CSS. `direction`, `gap` (the `--ui-space-*` steps), `align`,
 * `justify` and `wrap` (a row wraps unless `nowrap`). `stackBelow` turns a
 * row into a column when the space it sits in is narrower than that
 * breakpoint (a container query: the stack is wrapped in a full-width
 * frame that is the container, so use it on a stack that takes the full
 * width). Size a child with `StackItem`.
 *
 * @example
 * ```tsx
 * <Stack direction="row" justify="between" align="center" stackBelow="sm">
 *     <StackItem grow="grow"><Heading level={2}>Party</Heading></StackItem>
 *     <Button>Edit</Button>
 * </Stack>
 * ```
 */
export function Stack(props: {
    readonly direction?: 'column' | 'row'
    readonly gap?: Space
    readonly align?: 'start' | 'center' | 'end' | 'baseline' | 'stretch'
    readonly justify?: 'start' | 'center' | 'between' | 'around' | 'end'
    readonly wrap?: 'wrap' | 'nowrap'
    readonly stackBelow?: Breakpoint
    readonly children: SolidElement
}): SolidElement {
    const stack = () => (
        <div
            class={[
                'ui-stack',
                {
                    'ui-stack--row': props.direction === 'row',
                    'ui-stack--gap-none': props.gap === 'none',
                    'ui-stack--gap-2xs': props.gap === '2xs',
                    'ui-stack--gap-xs': props.gap === 'xs',
                    'ui-stack--gap-sm': !props.gap || props.gap === 'sm',
                    'ui-stack--gap-md': props.gap === 'md',
                    'ui-stack--gap-lg': props.gap === 'lg',
                    'ui-stack--gap-xl': props.gap === 'xl',
                    'ui-stack--align-start': props.align === 'start',
                    'ui-stack--align-center': props.align === 'center',
                    'ui-stack--align-end': props.align === 'end',
                    'ui-stack--align-baseline': props.align === 'baseline',
                    'ui-stack--align-stretch': props.align === 'stretch',
                    'ui-stack--justify-center': props.justify === 'center',
                    'ui-stack--justify-between': props.justify === 'between',
                    'ui-stack--justify-around': props.justify === 'around',
                    'ui-stack--justify-end': props.justify === 'end',
                    'ui-stack--wrap':
                        props.wrap === 'wrap' && props.direction !== 'row',
                    'ui-stack--nowrap': props.wrap === 'nowrap',
                    'ui-stack--below-xs': props.stackBelow === 'xs',
                    'ui-stack--below-sm': props.stackBelow === 'sm',
                    'ui-stack--below-md': props.stackBelow === 'md',
                    'ui-stack--below-lg': props.stackBelow === 'lg',
                },
            ]}
        >
            {props.children}
        </div>
    )
    return (
        <Show when={props.stackBelow} fallback={stack()}>
            <div class="ui-stack-frame">{stack()}</div>
        </Show>
    )
}

/**
 * Sizes one child of a `Stack`: `grow` takes the free space, `shrink="none"`
 * keeps its size, and `basis` starts it at a `--ui-stack-basis-*` width
 * (`full` for a whole row).
 */
export function StackItem(props: {
    readonly grow?: 'none' | 'grow'
    readonly shrink?: 'shrink' | 'none'
    readonly basis?: 'auto' | 'sm' | 'md' | 'lg' | 'full'
    readonly children: SolidElement
}): SolidElement {
    return (
        <div
            class={[
                'ui-stack-item',
                {
                    'ui-stack-item--grow': props.grow === 'grow',
                    'ui-stack-item--fixed': props.shrink === 'none',
                    'ui-stack-item--basis-sm': props.basis === 'sm',
                    'ui-stack-item--basis-md': props.basis === 'md',
                    'ui-stack-item--basis-lg': props.basis === 'lg',
                    'ui-stack-item--basis-full': props.basis === 'full',
                },
            ]}
        >
            {props.children}
        </div>
    )
}

/** The narrowest column a `Grid` keeps: `--ui-grid-min-column-sm` or `-lg`. */
export type GridMinColumn = 'sm' | 'lg'

/**
 * A grid. `2`, `3` and `4` are at most that many columns, fewer when the
 * grid's space is narrow (each at least `--ui-grid-min-column` wide);
 * `auto` fits as many such columns as there is room for. `planner` and
 * `arch` are two-column layouts that become one column in a narrow
 * container (`lg`, and 65rem for `arch`).
 *
 * `minColumn` (only with `2`, `3`, `4` or `auto`) gives this grid its own
 * narrowest column, `--ui-grid-min-column-sm` or `-lg`, where one app needs
 * two grid densities.
 */
export function Grid(
    props: { readonly children: SolidElement } & (
        | {
              readonly columns: 2 | 3 | 4 | 'auto'
              readonly minColumn?: GridMinColumn
          }
        | {
              readonly columns: 'planner' | 'arch'
              readonly minColumn?: undefined
          }
    )
): SolidElement {
    return (
        <div
            class={[
                'ui-grid',
                {
                    'ui-grid--cols-2': props.columns === 2,
                    'ui-grid--cols-3': props.columns === 3,
                    'ui-grid--cols-4': props.columns === 4,
                    'ui-grid--cols-auto': props.columns === 'auto',
                    'ui-grid--cols-planner': props.columns === 'planner',
                    'ui-grid--cols-arch': props.columns === 'arch',
                    'ui-grid--min-sm': props.minColumn === 'sm',
                    'ui-grid--min-lg': props.minColumn === 'lg',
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

/** A `Card`'s tones: each but `default` reads `--ui-card-<tone>-border` and `-bg`. */
/**
 * Its children edge to edge: the box cancels the page's side padding
 * (`--ui-page-padding-inline`), so a picture or a strip reaches the edges
 * of the page column. It stays inside `Page`'s max width: on a wide screen
 * it reaches the column's edges, not the window's.
 *
 * @example
 * ```tsx
 * <Bleed><Image src={banner} alt="" width={390} height={120} /></Bleed>
 * ```
 */
export function Bleed(props: {
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <div class="ui-bleed" data-testid={props.testId}>
            {props.children}
        </div>
    )
}

/**
 * A card's look: `default`, a colour tone, or `muted` (a quiet fill with
 * no edge, read from `--ui-card-muted-*`, for an aside like "Got a BLOCK?").
 */
export type CardTone =
    | 'default'
    | 'accent'
    | 'success'
    | 'warning'
    | 'danger'
    | 'violet'
    | 'muted'

export function Card(props: {
    readonly title?: string
    readonly badge?: SolidElement
    readonly tone?: CardTone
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
                    'ui-card--warning': props.tone === 'warning',
                    'ui-card--danger': props.tone === 'danger',
                    'ui-card--violet': props.tone === 'violet',
                    'ui-card--muted': props.tone === 'muted',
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

/** How a `StickyBottomBar`'s non-empty groups size: fit their content (`content`, default) or fill the bar (`full`). */
export type StickyBottomBarFill = 'content' | 'full'

export function StickyBottomBar(props: {
    readonly left?: SolidElement
    readonly center?: SolidElement
    readonly right?: SolidElement
    readonly fill?: StickyBottomBarFill
    readonly testId?: string
}): SolidElement {
    return (
        <div
            class={[
                'ui-bottom-bar',
                { 'ui-bottom-bar--full': props.fill === 'full' },
            ]}
            data-testid={props.testId}
        >
            <Show when={props.left}>
                {(left) => (
                    <div class="ui-bottom-bar-group ui-bottom-bar-group--left">
                        {left()}
                    </div>
                )}
            </Show>
            <Show when={props.center}>
                {(center) => (
                    <div class="ui-bottom-bar-group ui-bottom-bar-group--center">
                        {center()}
                    </div>
                )}
            </Show>
            <Show when={props.right}>
                {(right) => (
                    <div class="ui-bottom-bar-group ui-bottom-bar-group--right">
                        {right()}
                    </div>
                )}
            </Show>
        </div>
    )
}
