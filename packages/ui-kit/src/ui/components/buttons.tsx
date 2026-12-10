/** @jsxImportSource @solidjs/web */

import type { Element as SolidElement } from 'solid-js'

import { isPlainClick } from './plain-click.ts'

/**
 * A button's look: `Button`, `SubmitButton`, `LinkButton` and `FormSubmit`
 * share it. `dashed` is a dashed outline (an "Add a BLOCK" row), drawn from
 * the `--ui-button-dashed-*` tokens.
 */
export type ButtonVariant =
    | 'default'
    | 'primary'
    | 'danger'
    | 'ghost'
    | 'success'
    | 'dashed'

/** A button's size, full width and bottom edge. */
export type ButtonShape = {
    /**
     * `sm` is compact, `md` (the default) the usual height, `lg` a 52 px
     * call to action. Each reads its own `--ui-button-height-*` and
     * `--ui-button-radius-*` tokens.
     */
    readonly size?: 'sm' | 'md' | 'lg'
    /** Fills its container's width. */
    readonly fullWidth?: boolean
    /**
     * A 3 px bottom edge in a darker color, so the button looks pressable:
     * `--accent-edge` on primary, `--success-edge` on success,
     * `--border-strong` on default, `--danger` on danger. Ignored on
     * `dashed`, whose dashes go all round.
     */
    readonly edge?: boolean
}

/**
 * The classes of a button with `variant` (or `fallback` when none) and its
 * shape: one map for every part drawn as a button, so the four agree.
 */
export function buttonClasses(
    props: ButtonShape & { readonly variant?: ButtonVariant },
    fallback: ButtonVariant
) {
    const variant = props.variant ?? fallback
    return {
        'ui-button': true,
        'ui-button--primary': variant === 'primary',
        'ui-button--danger': variant === 'danger',
        'ui-button--ghost': variant === 'ghost',
        'ui-button--success': variant === 'success',
        'ui-button--dashed': variant === 'dashed',
        'ui-button--sm': props.size === 'sm',
        'ui-button--lg': props.size === 'lg',
        'ui-button--full': props.fullWidth === true,
        'ui-button--edge': props.edge === true && variant !== 'dashed',
    }
}

export function Button(
    props: ButtonShape & {
        readonly variant?: ButtonVariant
        readonly disabled?: boolean
        readonly onClick?: () => void
        readonly testId?: string
        /** Names this part for the `focus({ id })` Command. */
        readonly focusId?: string
        readonly children: SolidElement
    }
): SolidElement {
    return (
        <button
            type="button"
            data-testid={props.testId}
            data-focus-id={props.focusId}
            disabled={props.disabled}
            class={buttonClasses(props, 'default')}
            onClick={() => props.onClick?.()}
        >
            {props.children}
        </button>
    )
}

/** A form's submit button (primary unless `variant` says otherwise). */
export function SubmitButton(
    props: ButtonShape & {
        readonly variant?: ButtonVariant
        readonly disabled?: boolean
        readonly testId?: string
        /** Names this part for the `focus({ id })` Command. */
        readonly focusId?: string
        readonly children: SolidElement
    }
): SolidElement {
    return (
        <button
            type="submit"
            data-testid={props.testId}
            data-focus-id={props.focusId}
            disabled={props.disabled}
            class={buttonClasses(props, 'primary')}
        >
            {props.children}
        </button>
    )
}

/**
 * A link drawn as a button: a real `<a href>` with `Button`'s classes, for a
 * call to action that goes somewhere ("Sign in", "See your Binder"). It
 * works without JS and opens in a new tab with a modifier; with
 * `onNavigate`, a plain left click sends that instead (a `Navigated`
 * Message), as `Link` does. No `disabled`: a link that goes nowhere is not
 * a link (show a `Button` with `disabled`, or nothing).
 *
 * @example
 * ```tsx
 * <LinkButton href={signInHref(route())} variant="primary" size="lg" fullWidth edge>
 *   Sign in
 * </LinkButton>
 * ```
 */
export function LinkButton(
    props: ButtonShape & {
        readonly href: string
        readonly variant?: ButtonVariant
        /** Client-side handler for a plain click; omit it for a plain link (full page load). */
        readonly onNavigate?: () => void
        readonly testId?: string
        /** Names this part for the `focus({ id })` Command. */
        readonly focusId?: string
        readonly children: SolidElement
    }
): SolidElement {
    return (
        <a
            href={props.href}
            data-testid={props.testId}
            data-focus-id={props.focusId}
            class={buttonClasses(props, 'default')}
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
