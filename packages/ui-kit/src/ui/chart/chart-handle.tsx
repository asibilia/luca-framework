/** @jsxImportSource @solidjs/web */

import type { Element as SolidElement } from 'solid-js'

import { seriesClass } from './series-class.ts'

import type { ChartPoint, ChartSeries } from '../../logic/chart-geometry.ts'
import { createPointerDrag } from '../components/pointer-drag-core.ts'

/**
 * The viewBox point under the client point (`clientX`, `clientY`), from the
 * handle's `<svg>` box and its `viewBox`; undefined when the svg has no
 * size (not laid out yet) or no viewBox.
 */
function viewBoxPoint({
    handle,
    clientX,
    clientY,
}: {
    handle: Element
    clientX: number
    clientY: number
}): ChartPoint | undefined {
    const svg = handle.closest('svg')
    if (svg === null) return undefined
    const box = (svg.getAttribute('viewBox') ?? '')
        .trim()
        .split(/[\s,]+/)
        .map(Number)
    const [minX = 0, minY = 0, width = 0, height = 0] = box
    if (box.length !== 4 || box.some((n) => !Number.isFinite(n))) {
        return undefined
    }
    const rect = svg.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return undefined
    return {
        x: minX + ((clientX - rect.left) / rect.width) * width,
        y: minY + ((clientY - rect.top) / rect.height) * height,
    }
}

/**
 * A draggable chart point (a radar vertex, a target on a line), drawn as a
 * circle at (`x`, `y`) in viewBox units inside a `ChartFrame` set to
 * `interactive` (an `img` frame would hide it from the accessibility
 * tree). To the browser it is an ARIA slider: `label` names it, and
 * `value`, `min`, `max` and `valueText` describe it. It keeps pointer
 * positions itself (shown at most once per animation frame) and calls
 * back only when a drag starts (`onStart`), drops (`onDrop`, with the
 * point in viewBox coordinates) or is cancelled (`onCancel`: Escape, or
 * the browser cancelling the pointer). Arrow keys on the focused handle
 * call `onStep` with `step` or `-step` (a delta, as `PointerDrag` does),
 * so keyboards and browser agents can set it without dragging. An SVG
 * point holds no input, so its exact-value path is a `NumberField` beside
 * the chart, on the same value (`PointerDrag` has its own). Island code
 * only: it keeps browser state.
 */
export function ChartHandle(props: {
    /** Stable id of the handle. */
    readonly id: string
    /** The slider's accessible name. */
    readonly label: string
    readonly x: number
    readonly y: number
    readonly value: number
    readonly min: number
    readonly max: number
    readonly step: number
    /** The value as words for screen readers (left out, they read `value`). */
    readonly valueText?: string
    /** The handle's radius in viewBox units (default 6). */
    readonly radius?: number
    readonly series?: ChartSeries
    readonly onStart?: () => void
    readonly onDrop?: (at: ChartPoint) => void
    readonly onCancel?: () => void
    readonly onStep?: (by: number) => void
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
}): SolidElement {
    const drag = createPointerDrag({
        props,
        at: ({ el, clientX, clientY }) =>
            viewBoxPoint({ handle: el, clientX, clientY }),
        fallback: () => ({ x: props.x, y: props.y }),
    })

    return (
        <circle
            class={seriesClass({
                base: 'ui-chart-handle',
                series: props.series,
            })}
            data-id={props.id}
            cx={drag.preview()?.x ?? props.x}
            cy={drag.preview()?.y ?? props.y}
            r={props.radius ?? 6}
            role="slider"
            tabindex="0"
            aria-label={props.label}
            aria-valuemin={props.min}
            aria-valuemax={props.max}
            aria-valuenow={props.value}
            aria-valuetext={props.valueText}
            data-focus-id={props.focusId}
            onPointerDown={drag.onPointerDown}
            onPointerMove={drag.onPointerMove}
            onPointerUp={drag.onPointerUp}
            onPointerCancel={drag.onPointerCancel}
            onKeyDown={drag.onKeyDown}
        />
    )
}
