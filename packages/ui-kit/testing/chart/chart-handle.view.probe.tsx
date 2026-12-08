/**
 * A view probe for `chart-handle.test.ts`: drives a ChartHandle with real
 * pointer and keyboard events under happy-dom and prints the Messages sent.
 * The chart's svg is given a 400x200 box, so a 200x100 viewBox is at half
 * scale: a pointer at (100, 60) is at (50, 30) in viewBox coordinates.
 */
import { HandleView } from './chart-handle-view.tsx'

import { renderView } from '../../src/test/view.ts'

function pointer(el: Element, type: string, x: number, y: number) {
    el.dispatchEvent(
        new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            pointerId: 1,
            button: 0,
        })
    )
}

function key(el: Element, name: string) {
    el.dispatchEvent(
        new KeyboardEvent('keydown', {
            key: name,
            bubbles: true,
            cancelable: true,
        })
    )
}

function run(act: (handle: Element) => void) {
    const view = renderView({ view: HandleView, state: { x: 20, y: 20 } })
    const svg = document.querySelector('svg')
    if (svg) {
        svg.getBoundingClientRect = () =>
            ({
                left: 0,
                top: 0,
                right: 400,
                bottom: 200,
                width: 400,
                height: 200,
                x: 0,
                y: 0,
            }) as DOMRect
    }
    act(view.getByRole('slider', 'Strength'))
    const sent = [...view.sent]
    view.unmount()
    return sent
}

const drag = run((handle) => {
    pointer(handle, 'pointerdown', 40, 40)
    for (let i = 1; i <= 25; i++) pointer(handle, 'pointermove', 40 + i, 40)
    pointer(handle, 'pointerup', 100, 60)
})

const stepped = run((handle) => {
    key(handle, 'ArrowRight')
    key(handle, 'ArrowLeft')
    key(handle, 'ArrowUp')
    key(handle, 'ArrowDown')
})

console.log(JSON.stringify({ drag, stepped }))
