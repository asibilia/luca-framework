/**
 * A view probe for `view-test.test.ts`: runs under
 * `bun --conditions=browser` with the kit's DOM preload (via
 * `runViewProbe`), drives `CounterView` with `renderView`, and prints what
 * it saw as JSON.
 */
import { CounterView } from './counter-view.tsx'

import { renderView } from '../../src/test/view.ts'

const view = renderView({
    view: CounterView,
    state: { count: 0, note: '', size: 'small' },
})

const found = view.getByRole('button', 'Add one').textContent

view.click('button', 'Add one')
view.click('button', 'Add one')
view.type('textbox', 'Note', 'hello')
view.choose('combobox', 'Size', 'large')

function failure(run: () => unknown): string {
    try {
        run()
        return ''
    } catch (error) {
        return error instanceof Error ? error.message : String(error)
    }
}

console.log(
    JSON.stringify({
        found,
        sent: view.sent,
        noMatch: failure(() => view.getByRole('button', 'Nope')),
        many: failure(() => view.getByRole('button', 'Remove')),
    })
)
