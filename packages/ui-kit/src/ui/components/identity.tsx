/** @jsxImportSource @solidjs/web */

import { Show, type Element as SolidElement } from 'solid-js'

/** An `Avatar`'s sizes: 36, 44, 64 and 96 px by default (`--ui-avatar-size-*`). */
export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl'

/** An `Avatar`'s shapes, each read from `--ui-avatar-<variant>-radius`. */
export type AvatarVariant = 'circle' | 'square'

/**
 * An account's initial (one or two characters) in a shape. The letters are
 * decorative and upper-cased by CSS; `label` is the accessible name. With
 * `href` it is a link, otherwise an image-like span.
 *
 * @example
 * ```tsx
 * <Avatar initial="a" label="Your account" size="sm" href="/account" />
 * ```
 */
export function Avatar(props: {
    readonly initial: string
    readonly label: string
    readonly size?: AvatarSize
    readonly variant?: AvatarVariant
    readonly href?: string
    readonly testId?: string
}): SolidElement {
    const classes = () => [
        'ui-avatar',
        {
            'ui-avatar--sm': props.size === 'sm',
            'ui-avatar--md': !props.size || props.size === 'md',
            'ui-avatar--lg': props.size === 'lg',
            'ui-avatar--xl': props.size === 'xl',
            'ui-avatar--square': props.variant === 'square',
        },
    ]
    const letters = () => (
        <span class="ui-avatar-initial" aria-hidden="true">
            {props.initial}
        </span>
    )
    return (
        <Show
            when={props.href}
            fallback={
                <span
                    role="img"
                    aria-label={props.label}
                    data-testid={props.testId}
                    class={classes()}
                >
                    {letters()}
                </span>
            }
        >
            {(href) => (
                <a
                    href={href()}
                    aria-label={props.label}
                    data-testid={props.testId}
                    class={classes()}
                >
                    {letters()}
                </a>
            )}
        </Show>
    )
}

/** A `StatusDot`'s tones, each read from `--ui-status-dot-<tone>`. */
export type StatusDotTone = 'online' | 'offline' | 'warning' | 'danger'

/**
 * Words with a small coloured dot before them ("Online now"). The dot is
 * `aria-hidden`: the words carry the meaning, so they are always shown.
 */
export function StatusDot(props: {
    readonly tone: StatusDotTone
    readonly testId?: string
    readonly children: SolidElement
}): SolidElement {
    return (
        <span
            data-testid={props.testId}
            class={[
                'ui-status-dot',
                {
                    'ui-status-dot--online': props.tone === 'online',
                    'ui-status-dot--offline': props.tone === 'offline',
                    'ui-status-dot--warning': props.tone === 'warning',
                    'ui-status-dot--danger': props.tone === 'danger',
                },
            ]}
        >
            <span class="ui-status-dot-mark" aria-hidden="true" />
            <span>{props.children}</span>
        </span>
    )
}
