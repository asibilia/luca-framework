/** @jsxImportSource @solidjs/web */

import {
    createUniqueId,
    onSettled,
    Show,
    type Element as SolidElement,
} from 'solid-js'

import { Icon, type IconName } from './static.tsx'

/**
 * A button that opens the app's own content in a native popover
 * (`popover` + `popovertarget`). The browser keeps the open state, closes
 * it on Escape and on a click outside, and it works with JS off: a
 * documented exception to "the model holds all state".
 *
 * `trigger={{ icon: 'menu' }}` draws the trigger as that kit icon alone;
 * `label` is then only its accessible name (`aria-label`, "Options for
 * Lyra"), never shown.
 */
export function Popover(props: {
    /** The trigger button's text, or its accessible name with an icon `trigger`. */
    readonly label: string
    /** Draw the trigger as a kit icon; `label` names it. */
    readonly trigger?: { readonly icon: IconName }
    /** Names the trigger for the `focus({ id })` Command. */
    readonly focusId?: string
    readonly children: SolidElement
}): SolidElement {
    const id = createUniqueId()
    return (
        <>
            <Show
                when={props.trigger}
                fallback={
                    <button
                        type="button"
                        class="ui-button"
                        data-focus-id={props.focusId}
                        popovertarget={id}
                    >
                        {props.label}
                    </button>
                }
            >
                {(trigger) => (
                    <button
                        type="button"
                        class="ui-button ui-popover-trigger--icon"
                        aria-label={props.label}
                        data-focus-id={props.focusId}
                        popovertarget={id}
                    >
                        <Icon name={trigger().icon} />
                    </button>
                )}
            </Show>
            <div id={id} popover="auto" class="ui-popover">
                {props.children}
            </div>
        </>
    )
}

/** How long the tooltip waits after the pointer leaves before it closes. */
const POINTER_LEAVE_MS = 150

/**
 * A button with a short text tip, the app's own text only, in a native
 * `popover="manual"` element with `role="tooltip"` that the button names
 * with `aria-describedby`. It opens on hover and focus. It stays open while
 * the pointer is on the trigger or on the tip, or the trigger has focus
 * (WCAG 1.4.13), and closes when none of these holds, or on Escape. A short
 * delay after the pointer leaves lets it cross the gap to the tip. The
 * browser keeps the open state (not the model), and opening needs JS, so it
 * belongs in island code.
 */
export function Tooltip(props: {
    /** The trigger button's text. */
    readonly label: string
    /** The tip's text. */
    readonly text: string
    /** Names the trigger for the `focus({ id })` Command. */
    readonly focusId?: string
}): SolidElement {
    const id = createUniqueId()
    const sources = { trigger: false, tip: false, focus: false }
    let open = false
    let trigger: HTMLElement | undefined
    let closeTimer: ReturnType<typeof setTimeout> | undefined
    const tipOf = () => document.getElementById(id)
    const cancelClose = () => {
        if (closeTimer !== undefined) clearTimeout(closeTimer)
        closeTimer = undefined
    }
    const sync = (delay: number) => {
        cancelClose()
        const want = sources.trigger || sources.tip || sources.focus
        if (want === open) return
        if (want) {
            open = true
            tipOf()?.showPopover(trigger ? { source: trigger } : undefined)
            return
        }
        const close = () => {
            closeTimer = undefined
            open = false
            tipOf()?.hidePopover()
        }
        if (delay > 0) closeTimer = setTimeout(close, delay)
        else close()
    }
    const set = (source: keyof typeof sources, on: boolean, delay = 0) => {
        sources[source] = on
        sync(delay)
    }
    const enter = (source: 'trigger' | 'focus', el: HTMLElement) => {
        trigger = el
        set(source, true)
    }
    onSettled(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            sources.trigger = false
            sources.tip = false
            sources.focus = false
            sync(0)
        }
        document.addEventListener('keydown', onKeyDown)
        return () => {
            cancelClose()
            document.removeEventListener('keydown', onKeyDown)
        }
    })
    return (
        <>
            <button
                type="button"
                class="ui-button ui-button--ghost"
                data-focus-id={props.focusId}
                aria-describedby={id}
                onMouseEnter={(e) => enter('trigger', e.currentTarget)}
                onMouseLeave={() => set('trigger', false, POINTER_LEAVE_MS)}
                onFocus={(e) => enter('focus', e.currentTarget)}
                onBlur={() => set('focus', false)}
            >
                {props.label}
            </button>
            <div
                id={id}
                role="tooltip"
                popover="manual"
                class="ui-tooltip"
                onMouseEnter={() => set('tip', open)}
                onMouseLeave={() => set('tip', false, POINTER_LEAVE_MS)}
            >
                {props.text}
            </div>
        </>
    )
}
