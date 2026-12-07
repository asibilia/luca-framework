/**
 * A view probe for `dialog.test.ts`: runs under `bun --conditions=browser`
 * with the kit's DOM preload (via `runViewProbe`), opens the kit `Dialog`,
 * and prints what it saw as JSON: showModal use, the Tab trap, Escape, and
 * focus return.
 */
import { DialogView } from './dialog-view.tsx'

import { renderView } from '../../src/test/view.ts'

const showModalCalls: string[] = []
const original = HTMLDialogElement.prototype.showModal
HTMLDialogElement.prototype.showModal = function showModal() {
    showModalCalls.push(this.getAttribute('aria-label') ?? '')
    return original.call(this)
}

const view = renderView({ view: DialogView, state: {} })
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
const label = (el: Element | null) =>
    el === null ? '' : (el.getAttribute('aria-label') ?? el.textContent.trim())

const opener = view.getByRole('button', 'Open settings') as HTMLElement
opener.focus()
view.click('button', 'Open settings')
await tick()

const dialog = document.querySelector('dialog')
if (dialog === null) throw new Error('no <dialog> element after opening')
const focusables = Array.from(
    dialog.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href]'
    )
)
const first = focusables[0]
const last = focusables[focusables.length - 1]
if (first === undefined || last === undefined) {
    throw new Error('no focusable element inside the dialog')
}

function press(target: HTMLElement, key: string, shiftKey = false) {
    const event = new KeyboardEvent('keydown', {
        key,
        shiftKey,
        bubbles: true,
        cancelable: true,
    })
    target.dispatchEvent(event)
    return event
}

last.focus()
press(last, 'Tab')
const afterTabFromLast = label(document.activeElement)

first.focus()
press(first, 'Tab', true)
const afterShiftTabFromFirst = label(document.activeElement)

// Escape, as a browser does it: keydown first, then `cancel` unless the
// keydown was prevented.
const sentBeforeEscape = view.sent.length
const escape = press(last, 'Escape')
let defaultBlocked = escape.defaultPrevented
if (!escape.defaultPrevented) {
    const cancel = new Event('cancel', { bubbles: false, cancelable: true })
    dialog.dispatchEvent(cancel)
    defaultBlocked = cancel.defaultPrevented
    // A browser closes the dialog itself unless `cancel` was prevented.
    if (!cancel.defaultPrevented) dialog.close()
}
await tick()
const sentByEscape = view.sent.length - sentBeforeEscape
const openAfterEscape = dialog.isConnected && dialog.open

// The model closes it; focus goes back to the opener.
last.focus()
view.click('button', 'Model close')
await tick()
const focusAfterClose = label(document.activeElement)

console.log(
    JSON.stringify({
        tag: dialog.tagName,
        showModalCalls,
        first: label(first),
        last: label(last),
        afterTabFromLast,
        afterShiftTabFromFirst,
        sentByEscape,
        sent: view.sent,
        openAfterEscape,
        defaultBlocked,
        focusAfterClose,
    })
)
