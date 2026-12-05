/** @jsxImportSource @solidjs/web */

import { onSettled, Show, type Element as SolidElement } from 'solid-js'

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

export function Dialog(props: {
    readonly open: boolean
    readonly title: string
    readonly onClose: () => void
    readonly children: SolidElement
}): SolidElement {
    onSettled(() => {
        if (typeof window === 'undefined') return
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && props.open) {
                props.onClose()
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    })

    return (
        <Show when={props.open}>
            <div
                class="ui-dialog-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label={props.title}
                onClick={(e) => {
                    if (e.target === e.currentTarget) props.onClose()
                }}
            >
                <div class="ui-dialog">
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
            </div>
        </Show>
    )
}
