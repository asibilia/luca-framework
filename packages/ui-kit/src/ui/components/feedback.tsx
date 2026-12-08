/** @jsxImportSource @solidjs/web */

import { createEffect, Show, type Element as SolidElement } from 'solid-js'

import { Button } from './controls.tsx'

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
 * readers announce it (used by `<Query>`'s default error view).
 */
export function Notice(props: {
    readonly tone?: 'info' | 'success' | 'warning' | 'danger'
    readonly title: string
    readonly description?: string
    readonly action?: SolidElement
}): SolidElement {
    return (
        <div
            role={props.tone === 'danger' ? 'alert' : undefined}
            class={[
                'ui-notice',
                {
                    'ui-notice--info': !props.tone || props.tone === 'info',
                    'ui-notice--success': props.tone === 'success',
                    'ui-notice--warning': props.tone === 'warning',
                    'ui-notice--danger': props.tone === 'danger',
                },
            ]}
        >
            <strong class="ui-heading ui-heading--3">{props.title}</strong>
            <Show when={props.description}>
                {(desc) => <p class="ui-text ui-text--muted">{desc()}</p>}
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
