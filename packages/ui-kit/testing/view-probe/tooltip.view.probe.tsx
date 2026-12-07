/**
 * A view probe for `popover.test.ts`: runs under `bun --conditions=browser`
 * with the kit's DOM preload (via `runViewProbe`), drives the tooltip with
 * hover, focus and Escape, and prints whether it was open after each step as
 * JSON. happy-dom has no native popover, so the probe records what the part
 * asks the browser to do (`showPopover`, `hidePopover`, `togglePopover`).
 */
import { PopoverView } from './popover-view.tsx'

import { renderView } from '../../src/test/view.ts'

const proto = HTMLElement.prototype as unknown as Record<string, unknown>
function setOpen(el: HTMLElement, open: boolean) {
    el.setAttribute('data-probe-open', String(open))
}
proto.showPopover = function (this: HTMLElement) {
    setOpen(this, true)
}
proto.hidePopover = function (this: HTMLElement) {
    setOpen(this, false)
}
proto.togglePopover = function (this: HTMLElement, force?: boolean) {
    const next = force ?? this.getAttribute('data-probe-open') !== 'true'
    setOpen(this, next)
    return next
}

const view = renderView({ view: PopoverView, state: {} })
const trigger = view.getByRole('button', 'Info') as HTMLElement
const tip = document.querySelector('[role="tooltip"]') as HTMLElement

const isOpen = () => tip.getAttribute('data-probe-open') === 'true'
const escape = () =>
    trigger.dispatchEvent(
        new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        })
    )

const initial = isOpen()
for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter']) {
    trigger.dispatchEvent(new Event(type, { bubbles: type.endsWith('over') }))
}
const afterHover = isOpen()
escape()
const afterHoverEscape = isOpen()
trigger.focus()
const afterFocus = isOpen()
escape()
const afterFocusEscape = isOpen()

const fire = (el: HTMLElement, type: string) =>
    el.dispatchEvent(new Event(type, { bubbles: false }))
const wait = () => new Promise((resolve) => setTimeout(resolve, 400))

// Pointer crosses from the trigger to the tip: it stays open (WCAG 1.4.13).
trigger.blur()
await wait()
fire(trigger, 'mouseenter')
fire(trigger, 'mouseleave')
fire(tip, 'mouseenter')
await wait()
const afterTipHover = isOpen()
fire(tip, 'mouseleave')
await wait()
const afterTipLeave = isOpen()

// Leaving the trigger while it has focus keeps the tip open.
trigger.focus()
fire(trigger, 'mouseenter')
fire(trigger, 'mouseleave')
await wait()
const afterLeaveWhileFocused = isOpen()
trigger.blur()
await wait()
const afterBlur = isOpen()

console.log(
    JSON.stringify({
        afterTipHover,
        afterTipLeave,
        afterLeaveWhileFocused,
        afterBlur,
        initial,
        afterHover,
        afterHoverEscape,
        afterFocus,
        afterFocusEscape,
    })
)
