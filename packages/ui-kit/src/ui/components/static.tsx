/** @jsxImportSource @solidjs/web */

import { Show, type Element as SolidElement } from 'solid-js'

/**
 * The kit's static parts: they work at zero JS and never render a `style`
 * attribute.
 */

/** Where a `Disclosure` draws its toggle marker: `start` (the default) or `end` (right side of the row). */
export type DisclosureMarker = 'start' | 'end'

/**
 * A native `<details>`/`<summary>` disclosure. Its content stays in the
 * server HTML while it is closed.
 */
export function Disclosure(props: {
    readonly summary: string
    readonly children: SolidElement
    /** Where the toggle marker sits: `start` (default) or `end`. */
    readonly marker?: DisclosureMarker
    /** Names its `<summary>` for the `focus({ id })` Command. */
    readonly focusId?: string
}): SolidElement {
    return (
        <details
            class={[
                'ui-disclosure',
                { 'ui-disclosure--marker-end': props.marker === 'end' },
            ]}
        >
            <summary
                class="ui-disclosure-summary"
                data-focus-id={props.focusId}
            >
                {props.summary}
            </summary>
            <div class="ui-disclosure-body">{props.children}</div>
        </details>
    )
}

/** A native `<progress>` bar. Show it only while work is running. */
export function Progress(props: {
    readonly value: number
    readonly max: number
    readonly label: string
}): SolidElement {
    return (
        <progress
            class="ui-progress"
            value={props.value}
            max={props.max}
            aria-label={props.label}
        />
    )
}

/** The props every `Image` takes. */
interface ImageBase {
    readonly alt: string
    readonly width: number
    readonly height: number
    readonly pixelated?: boolean
    readonly loading?: 'lazy' | 'eager'
}

/**
 * An `Image`'s props: a `src`, a `fallback` label, or both. With no `src`
 * a `fallback` is required (the panel is all there is to draw).
 */
export type ImageProps = ImageBase &
    (
        | { readonly src: string; readonly fallback?: string }
        | { readonly src?: undefined; readonly fallback: string }
    )

/**
 * An image with a required size and description, so it never shifts layout
 * or lacks one. `src` is same-origin unless its host is in the app's `img`
 * hosts (`src/security.ts`); `ui-kit check` checks string literals.
 *
 * `pixelated` scales pixel art crisply. `loading` defaults to `'lazy'`; pass
 * `'eager'` for an image in the first screen, such as a page's first picture.
 *
 * `fallback` is a short label for when the picture can't be shown: the
 * `<img>` sits in a frame (`.ui-image-frame`), and a missing picture draws
 * as a panel of the image's own size with the label (`--ui-image-fallback-*`
 * tokens), never a broken-image icon. With JS off, CSS draws the panel over
 * a broken `<img>` in Chromium and Firefox (square-cornered, so it covers
 * Chromium's icon in the corner); WebKit draws nothing there until the
 * island client marks the frame failed. The frame is
 * sized by an `<svg>` of the image's `width` and `height` (a broken `<img>`
 * sizes differently per engine); with no `src` that panel is all that is
 * drawn (no request), named by `alt`. Without `fallback` the markup is a
 * bare `<img>`.
 *
 * @example
 * ```tsx
 * <Image src={art} alt="Pikachu" width={96} height={96} fallback="Pikachu" />
 * <Image alt="No picture yet" width={96} height={96} fallback="Pikachu" />
 * ```
 */
export function Image(props: ImageProps): SolidElement {
    const img = (src: string) => (
        <img
            class={
                props.pixelated === true
                    ? 'ui-image ui-image--pixelated'
                    : 'ui-image'
            }
            src={src}
            alt={props.alt}
            width={props.width}
            height={props.height}
            loading={props.loading ?? 'lazy'}
            decoding="async"
            data-fallback={props.fallback}
        />
    )
    return (
        <Show when={props.fallback} fallback={img(props.src ?? '')}>
            {(label) => (
                <span
                    class={[
                        'ui-image-frame',
                        { 'ui-image-frame--empty': !props.src },
                    ]}
                >
                    {/* Sizes the frame in every engine, broken picture or not. */}
                    <svg
                        class="ui-image-panel"
                        width={props.width}
                        height={props.height}
                        viewBox={`0 0 ${props.width} ${props.height}`}
                        role={props.src ? undefined : 'img'}
                        aria-label={props.src ? undefined : props.alt}
                        aria-hidden={props.src ? 'true' : undefined}
                    />
                    <Show when={props.src}>{(src) => img(src())}</Show>
                    <span class="ui-image-fallback" aria-hidden="true">
                        {label()}
                    </span>
                </span>
            )}
        </Show>
    )
}

const ICON_PATHS = {
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12l5 5L20 7',
    info: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 11v6M12 7h.01',
    warning: 'M12 3L2 21h20L12 3zM12 10v5M12 18h.01',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3z',
    target: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
    upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
    search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM21 21l-5-5',
    'chevron-up': 'M6 15l6-6 6 6',
    'chevron-down': 'M6 9l6 6 6-6',
    'chevron-left': 'M15 6l-6 6 6 6',
    'chevron-right': 'M9 6l6 6-6 6',
    home: 'M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    swap: 'M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7',
    calendar:
        'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
    menu: 'M4 6h16M4 12h16M4 18h16',
    settings:
        'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM12 2v3M12 19v3M4.9 4.9L7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1',
    help: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
    gift: 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z',
    download: 'M12 4v12M7 11l5 5 5-5M4 16v4h16v-4',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    'more-vertical': 'M12 5h.01M12 12h.01M12 19h.01',
} as const

/** The names of the kit's interface icons. */
export type IconName = keyof typeof ICON_PATHS

/** Whether `value` names one of the kit's icons (`IconName`). */
export function isIconName(value: unknown): value is IconName {
    return typeof value === 'string' && Object.hasOwn(ICON_PATHS, value)
}

/**
 * An interface icon: bundled inline SVG drawn in `currentColor`. With a
 * `label` it has that accessible name; without one it is `aria-hidden`.
 */
export function Icon(props: {
    readonly name: IconName
    readonly label?: string
}): SolidElement {
    return (
        <svg
            class="ui-icon"
            viewBox="0 0 24 24"
            width="1em"
            height="1em"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            role={props.label === undefined ? undefined : 'img'}
            aria-label={props.label}
            aria-hidden={props.label === undefined ? 'true' : undefined}
        >
            <path d={ICON_PATHS[props.name]} />
        </svg>
    )
}
