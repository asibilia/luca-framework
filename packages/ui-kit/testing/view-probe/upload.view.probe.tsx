/**
 * A view probe for `upload-file.test.ts`: drops a 524,288-byte `game.dsv`
 * on the `UploadView`'s `DropZone` (whose model sends it with
 * `uploadFile`), waits for the result, and prints what the fake server
 * function was called with and what `toMessage` got, as JSON.
 */
import { UploadView, uploadCalls, uploadResults } from './upload-view.tsx'

import { renderView } from '../../src/test/view.ts'

renderView({ view: UploadView, state: {} })

const file = new File([new Uint8Array(524_288)], 'game.dsv')
const list = { length: 1, item: () => file, 0: file }

// Dropped on the zone's own file input: the event bubbles up to the zone.
const zoneInput = document.querySelector('#save') as Element
const drop = new Event('drop', { bubbles: true, cancelable: true })
Object.defineProperty(drop, 'dataTransfer', {
    value: { files: list, types: ['Files'] },
})
zoneInput.dispatchEvent(drop)

for (let i = 0; i < 20; i += 1)
    await new Promise((resolve) => setTimeout(resolve, 0))

console.log(JSON.stringify({ calls: uploadCalls, results: uploadResults }))
