/**
 * A view probe for `pointer-drag.test.ts`: drives `DragView` with real
 * pointer and keyboard events under happy-dom and prints the Messages sent.
 */
import { DragView } from './pointer-drag-view.tsx'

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

function run(act: (handle: Element, view: ReturnType<typeof make>) => void) {
    const view = make()
    act(view.getByRole('slider', 'Weight'), view)
    const sent = [...view.sent]
    view.unmount()
    return sent
}

function make() {
    return renderView({ view: DragView, state: { value: 50 } })
}

const drag = run((handle) => {
    pointer(handle, 'pointerdown', 10, 10)
    for (let i = 1; i <= 25; i++) pointer(handle, 'pointermove', 10 + i, 10)
    pointer(handle, 'pointerup', 40, 10)
})

const cancelled = run((handle) => {
    pointer(handle, 'pointerdown', 10, 10)
    pointer(handle, 'pointermove', 20, 10)
    key(handle, 'Escape')
})

const stepped = run((handle) => {
    key(handle, 'ArrowRight')
    key(handle, 'ArrowLeft')
    key(handle, 'ArrowUp')
    key(handle, 'ArrowDown')
})

const typed = run((_handle, view) => {
    view.type('spinbutton', 'Weight value', '42')
})

console.log(JSON.stringify({ drag, cancelled, stepped, typed }))
