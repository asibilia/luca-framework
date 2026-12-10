/**
 * A view probe for `form-controls.test.ts`: drives `ControlsView` with
 * `renderView` (changing each control, and pressing arrow keys on the
 * slider) and prints the Messages sent as JSON.
 */
import { ControlsView } from './controls-view.tsx'

import { renderView } from '../../src/test/view.ts'

const view = renderView({
    view: ControlsView,
    state: { size: 'small', shape: 'round', power: 5, level: 3, look: 'ember' },
})

view.choose('combobox', 'Size', 'large')
view.choose('group', 'Shape', 'Square')
view.type('slider', 'Power', '8')
view.type('spinbutton', 'Level', '42')
view.choose('group', 'Shape', 'No shape')
view.choose('group', 'Look', 'Frost')
const afterChanges = [...view.sent]

const slider = view.getByRole('slider', 'Power')
slider.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
)
slider.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })
)

console.log(
    JSON.stringify({
        afterChanges,
        afterKeys: view.sent.slice(afterChanges.length),
    })
)
