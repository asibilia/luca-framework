/** @jsxImportSource @solidjs/web */

import { createSignal, onCleanup, type Element as SolidElement } from 'solid-js'

import type { ChartSeries } from './chart.tsx'

/** Arrow keys and the direction each one steps the value in. */
const STEP_KEYS: Readonly<Record<string, number>> = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
}

/** A point in the chart's viewBox units. */
export interface ChartPoint {
    readonly x: number
    readonly y: number
}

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
 * tree). To the
 * browser it is an ARIA slider: `label` names it, and `value`, `min`, `max`
 * and `valueText` describe it. It keeps pointer positions itself (shown at
 * most once per animation frame) and calls back only when a drag starts
 * (`onStart`), drops (`onDrop`, with the point in viewBox coordinates) or
 * is cancelled (`onCancel`: Escape, or the browser cancelling the
 * pointer). Arrow keys on the focused handle call `onStep` with `step` or
 * `-step`, so keyboards and browser agents can set it without dragging.
 * Island code only: it keeps browser state.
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
    /** The value as words for screen readers (default: the number). */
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
    const [preview, setPreview] = createSignal<ChartPoint | undefined>(
        undefined
    )
    let pointerId: number | undefined
    let captured = false
    let lastX = 0
    let lastY = 0
    let frame: number | undefined

    const at = (handle: Element) =>
        viewBoxPoint({ handle, clientX: lastX, clientY: lastY })

    const stopFrame = () => {
        if (frame !== undefined) cancelAnimationFrame(frame)
        frame = undefined
    }
    const end = (handle: Element) => {
        stopFrame()
        if (captured && pointerId !== undefined) {
            try {
                handle.releasePointerCapture(pointerId)
            } catch {
                // the browser already released it
            }
        }
        captured = false
        pointerId = undefined
        setPreview(undefined)
    }
    onCleanup(stopFrame)

    const cls = () =>
        props.series === undefined
            ? 'ui-chart-handle'
            : `ui-chart-handle ui-chart-${props.series}`

    return (
        <circle
            class={cls()}
            data-id={props.id}
            cx={preview()?.x ?? props.x}
            cy={preview()?.y ?? props.y}
            r={props.radius ?? 6}
            role="slider"
            tabindex="0"
            aria-label={props.label}
            aria-valuemin={props.min}
            aria-valuemax={props.max}
            aria-valuenow={props.value}
            aria-valuetext={props.valueText}
            data-focus-id={props.focusId}
            onPointerDown={(e) => {
                if (pointerId !== undefined || e.button !== 0) return
                pointerId = e.pointerId
                lastX = e.clientX
                lastY = e.clientY
                // A synthetic pointer can't be captured; the drag still runs
                // on the handle's own events.
                try {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    captured = true
                } catch {
                    captured = false
                }
                props.onStart?.()
            }}
            onPointerMove={(e) => {
                if (e.pointerId !== pointerId) return
                lastX = e.clientX
                lastY = e.clientY
                if (frame !== undefined) return
                const handle = e.currentTarget
                frame = requestAnimationFrame(() => {
                    frame = undefined
                    if (pointerId !== undefined) setPreview(at(handle))
                })
            }}
            onPointerUp={(e) => {
                if (e.pointerId !== pointerId) return
                lastX = e.clientX
                lastY = e.clientY
                const point = at(e.currentTarget) ?? { x: props.x, y: props.y }
                end(e.currentTarget)
                props.onDrop?.(point)
            }}
            onPointerCancel={(e) => {
                if (e.pointerId !== pointerId) return
                end(e.currentTarget)
                props.onCancel?.()
            }}
            onKeyDown={(e) => {
                if (e.key === 'Escape' && pointerId !== undefined) {
                    e.preventDefault()
                    end(e.currentTarget)
                    props.onCancel?.()
                    return
                }
                const direction = STEP_KEYS[e.key]
                if (direction === undefined || pointerId !== undefined) return
                e.preventDefault()
                props.onStep?.(direction * props.step)
            }}
        />
    )
}
