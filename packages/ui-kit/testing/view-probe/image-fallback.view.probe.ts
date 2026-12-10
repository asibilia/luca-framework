/**
 * A view probe for `src/client/image-fallback.test.ts`: runs under
 * `bun --conditions=browser` with the kit's DOM preload (via
 * `runViewProbe`). Three framed pictures: one already failed before the
 * watcher starts, one loaded, one that fails (then loads) after. Prints
 * each frame's `data-ui-image` at each step, as JSON.
 */
import { watchImageFallbacks } from '../../src/client/image-fallback.ts'

document.body.innerHTML = [
    '<span class="ui-image-frame" id="early"><img src="/gone.png" alt="Gone"></span>',
    '<span class="ui-image-frame" id="loaded"><img src="/ok.png" alt="Ok"></span>',
    '<span class="ui-image-frame" id="late"><img src="/late.png" alt="Late"></span>',
    '<img id="bare" src="/bare.png" alt="Bare">',
].join('')

/** Sets the read-only load state happy-dom can't fetch for us. */
function settle(id: string, done: { complete: boolean; naturalWidth: number }) {
    const img = document.querySelector(`#${id} > img`)
    if (img === null) throw new Error(`no image in #${id}`)
    Object.defineProperty(img, 'complete', { value: done.complete })
    Object.defineProperty(img, 'naturalWidth', { value: done.naturalWidth })
    return img
}

settle('early', { complete: true, naturalWidth: 0 })
settle('loaded', { complete: true, naturalWidth: 64 })
const late = settle('late', { complete: false, naturalWidth: 0 })

const state = () =>
    Object.fromEntries(
        ['early', 'loaded', 'late'].map((id) => [
            id,
            document.getElementById(id)?.getAttribute('data-ui-image') ?? null,
        ])
    )

const stop = watchImageFallbacks(document)
const afterStart = state()
late.dispatchEvent(new Event('error'))
document.getElementById('bare')?.dispatchEvent(new Event('error'))
const afterError = state()
const bareMarked = document
    .getElementById('bare')
    ?.hasAttribute('data-ui-image')
late.dispatchEvent(new Event('load'))
const afterLoad = state()
stop()
late.dispatchEvent(new Event('error'))
const afterStop = state()

console.log(
    JSON.stringify({ afterStart, afterError, afterLoad, afterStop, bareMarked })
)
