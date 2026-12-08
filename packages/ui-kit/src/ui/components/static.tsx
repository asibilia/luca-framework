/** @jsxImportSource @solidjs/web */

import type { Element as SolidElement } from 'solid-js'

/**
 * The kit's static parts: they work at zero JS and never render a `style`
 * attribute.
 */

/**
 * A native `<details>`/`<summary>` disclosure. Its content stays in the
 * server HTML while it is closed.
 */
export function Disclosure(props: {
    readonly summary: string
    readonly children: SolidElement
    /** Names its `<summary>` for the `focus({ id })` Command. */
    readonly focusId?: string
}): SolidElement {
    return (
        <details class="ui-disclosure">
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

/**
 * An image with a required size and description, so it never shifts layout
 * or lacks one. `src` is same-origin unless its host is in the app's `img`
 * hosts (`src/security.ts`); `ui-kit check` checks string literals.
 *
 * `pixelated` scales pixel art crisply. `loading` defaults to `'lazy'`; pass
 * `'eager'` for an image in the first screen, such as a page's first picture.
 */
export function Image(props: {
    readonly src: string
    readonly alt: string
    readonly width: number
    readonly height: number
    readonly pixelated?: boolean
    readonly loading?: 'lazy' | 'eager'
}): SolidElement {
    return (
        <img
            class={
                props.pixelated === true
                    ? 'ui-image ui-image--pixelated'
                    : 'ui-image'
            }
            src={props.src}
            alt={props.alt}
            width={props.width}
            height={props.height}
            loading={props.loading ?? 'lazy'}
            decoding="async"
        />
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
} as const

/** The names of the kit's interface icons. */
export type IconName = keyof typeof ICON_PATHS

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
