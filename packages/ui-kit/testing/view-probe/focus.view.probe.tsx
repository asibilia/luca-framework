/**
 * A view probe for `command-runner-clipboard.test.ts`: runs under
 * `bun --conditions=browser` with the kit's DOM preload (via
 * `runViewProbe`), clicks the buttons of `FocusCommandView` (whose model
 * returns `focus({ id })`), and prints the `data-focus-id` of
 * `document.activeElement` after each click, the radio the last click
 * focused, and the warnings, as JSON.
 */
import { FocusCommandView } from './focus-command-view.tsx'

import { renderView } from '../../src/test/view.ts'

// `runViewProbe` fails on any stderr output, so keep the warnings here.
const warnings: string[] = []
console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '))
}

const view = renderView({ view: FocusCommandView, state: {} })
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
const focusedId = () =>
    document.activeElement?.getAttribute('data-focus-id') ?? ''

/**
 * Clicks as a browser does, with no `flush()` after it, so Solid commits
 * on its own schedule before the Command looks for the part.
 */
async function press(name: string): Promise<string> {
    const button = view.getByRole('button', name)
    if (!(button instanceof HTMLElement)) {
        throw new Error(`"${name}" is not an HTML element`)
    }
    button.click()
    await tick()
    return focusedId()
}

const afterName = await press('Edit name')
const afterTop = await press('Back to top')
const afterLate = await press('Add late field')
const afterMissing = await press('Focus nothing')
const afterSize = await press('Pick size')
const active = document.activeElement
const sizeRadio =
    active instanceof HTMLInputElement
        ? { type: active.type, value: active.value, checked: active.checked }
        : null

console.log(
    JSON.stringify({
        afterName,
        afterTop,
        afterLate,
        afterMissing,
        afterSize,
        sizeRadio,
        warnings,
    })
)
