/** @jsxImportSource @solidjs/web */

import { createEffect, Show, type Element as SolidElement } from 'solid-js'

import { Button } from './buttons.tsx'
import { Icon, type IconName } from './static.tsx'

export function Spinner(props: { readonly label?: string }): SolidElement {
    return (
        <div class="ui-spinner-wrap" role="status" aria-live="polite">
            <span class="ui-spinner" aria-hidden="true" />
            <span>{props.label ?? 'Loading...'}</span>
        </div>
    )
}

/**
 * Inline status message. `tone="danger"` also sets `role="alert"` so screen
 * readers announce it (used by `<Query>`'s default error view);
 * `announce="none"` keeps a danger notice quiet (a static warning that is
 * not news), and `announce="alert"` announces any tone. `icon` draws a kit
 * icon before the title (none by default). Each tone's fill, edge, title
 * and text colours are `--ui-notice-<tone>-*` tokens.
 *
 * @example
 * ```tsx
 * <Notice tone="danger" announce="none" icon="warning" title="Mighty Pokemon"
 *   description="It can't be traded." />
 * ```
 */
export function Notice(props: {
    readonly tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger'
    readonly title: string
    readonly description?: string
    readonly action?: SolidElement
    /** A kit icon before the title; none by default. */
    readonly icon?: IconName
    /** `alert` announces it (`role="alert"`); `none` never does. Default: only `danger` is announced. */
    readonly announce?: 'alert' | 'none'
}): SolidElement {
    const announced = () =>
        props.announce === undefined
            ? props.tone === 'danger'
            : props.announce === 'alert'
    const title = () => (
        <strong class="ui-heading ui-heading--3 ui-notice-title">
            {props.title}
        </strong>
    )
    return (
        <div
            role={announced() ? 'alert' : undefined}
            class={[
                'ui-notice',
                {
                    'ui-notice--neutral': props.tone === 'neutral',
                    'ui-notice--info': !props.tone || props.tone === 'info',
                    'ui-notice--success': props.tone === 'success',
                    'ui-notice--warning': props.tone === 'warning',
                    'ui-notice--danger': props.tone === 'danger',
                },
            ]}
        >
            <Show when={props.icon} fallback={title()}>
                {(icon) => (
                    <div class="ui-notice-head">
                        <Icon name={icon()} />
                        {title()}
                    </div>
                )}
            </Show>
            <Show when={props.description}>
                {(desc) => (
                    <p class="ui-text ui-text--muted ui-notice-text">
                        {desc()}
                    </p>
                )}
            </Show>
            <Show when={props.action}>
                {(act) => (
                    <div class="ui-stack ui-stack--row ui-stack--gap-sm">
                        {act()}
                    </div>
                )}
            </Show>
        </div>
    )
}

export function Toast(props: {
    readonly tone: 'success' | 'warning' | 'danger'
    readonly message: string
    readonly onDismiss?: () => void
}): SolidElement {
    return (
        <div
            role="status"
            class={[
                'ui-toast-bar',
                {
                    'ui-toast-bar--success': props.tone === 'success',
                    'ui-toast-bar--warning': props.tone === 'warning',
                    'ui-toast-bar--danger': props.tone === 'danger',
                },
            ]}
        >
            <span>{props.message}</span>
            <Show when={props.onDismiss}>
                {(dismiss) => (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => dismiss()()}
                    >
                        Dismiss
                    </Button>
                )}
            </Show>
        </div>
    )
}

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Tab from the last focusable part wraps to the first, Shift+Tab the other way. */
function trapTab(dialog: HTMLDialogElement, e: KeyboardEvent) {
    const parts = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
    const first = parts[0]
    const last = parts[parts.length - 1]
    if (first === undefined || last === undefined) return
    const active = document.activeElement
    const target = e.shiftKey
        ? active === first || !dialog.contains(active)
            ? last
            : undefined
        : active === last || !dialog.contains(active)
          ? first
          : undefined
    if (target === undefined) return
    e.preventDefault()
    target.focus()
}

/**
 * A modal dialog on the native `<dialog>`, opened with `showModal()`. The
 * model is the only source of `open`: Escape and the backdrop send
 * `onClose` and the dialog stays open until `open` turns false. Tab stays
 * inside while it's open, and closing returns focus to the opener.
 */
export function Dialog(props: {
    readonly open: boolean
    readonly title: string
    readonly onClose: () => void
    readonly children: SolidElement
}): SolidElement {
    let dialogEl: HTMLDialogElement | undefined
    let opener: HTMLElement | undefined

    createEffect(
        () => props.open,
        (open) => {
            const el = dialogEl
            if (el === undefined) return
            if (open && !el.open) {
                const active = document.activeElement
                opener = active instanceof HTMLElement ? active : undefined
                el.showModal()
            } else if (!open && el.open) {
                el.close()
                opener?.focus()
                opener = undefined
            }
        }
    )

    return (
        <dialog
            ref={(el: HTMLDialogElement) => {
                dialogEl = el
            }}
            class="ui-dialog"
            aria-label={props.title}
            onCancel={(e) => {
                e.preventDefault()
                props.onClose()
            }}
            onKeyDown={(e) => {
                if (e.key === 'Escape') {
                    e.preventDefault()
                    props.onClose()
                } else if (e.key === 'Tab') {
                    trapTab(e.currentTarget, e)
                }
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget) props.onClose()
            }}
        >
            <Show when={props.open}>
                <div class="ui-dialog-body">
                    <div class="ui-card-head">
                        <h2 class="ui-heading ui-heading--2">{props.title}</h2>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => props.onClose()}
                        >
                            Close
                        </Button>
                    </div>
                    {props.children}
                </div>
            </Show>
        </dialog>
    )
}
