/**
 * A view probe for `file-input.test.ts`: picks a file in a FileInput and
 * drops one on a DropZone, then prints the Messages sent as JSON.
 */
import { FileView } from './file-view.tsx'

import { renderView } from '../../src/test/view.ts'

const view = renderView({ view: FileView, state: {} })

const file = new File(['{}'], 'gear.json', { type: 'application/json' })
const list = { length: 1, item: () => file, 0: file }

const picker = document.querySelector('#picked') as Element
Object.defineProperty(picker, 'files', { value: list, configurable: true })
picker.dispatchEvent(new Event('change', { bubbles: true }))

// Dropped on the zone's own file input: the event bubbles up to the zone.
const zoneInput = document.querySelector('#dropped') as Element
const drop = new Event('drop', { bubbles: true, cancelable: true })
Object.defineProperty(drop, 'dataTransfer', {
    value: { files: list, types: ['Files'] },
})
zoneInput.dispatchEvent(drop)

console.log(JSON.stringify({ sent: view.sent }))
