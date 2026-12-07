/** @jsxImportSource @solidjs/web */

import type { Element as SolidElement } from 'solid-js'

import { createPointerDrag, exactNumber } from './pointer-drag-core.ts'

function clamp({
    value,
    min,
    max,
}: {
    value: number
    min: number
    max: number
}): number {
    return Math.min(max, Math.max(min, value))
}

/**
 * The value under a pointer at `x` on a track, snapped to `step`; undefined
 * when the track has no width (not laid out yet).
 */
function valueAt({
    track,
    x,
    min,
    max,
    step,
}: {
    track: Element
    x: number
    min: number
    max: number
    step: number
}): number | undefined {
    const rect = track.getBoundingClientRect()
    if (rect.width <= 0) return undefined
    const ratio = clamp({
        value: (x - rect.left) / rect.width,
        min: 0,
        max: 1,
    })
    const snapped = min + Math.round((ratio * (max - min)) / step) * step
    return clamp({ value: snapped, min, max })
}

/**
 * A pointer drag along a track, an ARIA slider. It keeps pointer positions
 * itself (shown at most once per animation frame) and calls back only when
 * a drag starts (`onStart`), drops (`onDrop`, with the value under the
 * pointer) or is cancelled (`onCancel`: Escape, or the browser cancelling
 * the pointer). Arrow keys on the focused track call `onStep` with `step`
 * or `-step` (a delta, as `ChartHandle` does: the model owns the value and
 * its bounds; a `Slider` is a native input, so it reports the new value),
 * and the paired number field (`valueLabel`) calls `onValue` with an exact
 * typed value, so keyboards and browser agents can do everything a drag
 * does. Island code only: it keeps browser state.
 */
export function PointerDrag(props: {
    /** The slider's accessible name. */
    readonly label: string
    /** The exact-value number field's accessible name. */
    readonly valueLabel: string
    readonly value: number
    readonly min: number
    readonly max: number
    readonly step: number
    /** The value as words for screen readers (default: the number). */
    readonly valueText?: string
    readonly onStart?: () => void
    readonly onDrop?: (value: number) => void
    readonly onCancel?: () => void
    readonly onStep?: (by: number) => void
    readonly onValue?: (value: number) => void
    readonly testId?: string
    /** Names this part for the `focus({ id })` Command. */
    readonly focusId?: string
}): SolidElement {
    const drag = createPointerDrag({
        props,
        at: ({ el, clientX }) => {
            const { min, max, step } = props
            return valueAt({ track: el, x: clientX, min, max, step })
        },
        fallback: () => props.value,
    })

    const shown = () => drag.preview() ?? props.value
    const range = () => Math.max(props.max - props.min, Number.EPSILON)
    const percent = () => {
        const ratio = (shown() - props.min) / range()
        return clamp({ value: ratio * 100, min: 0, max: 100 })
    }

    return (
        <div class="ui-pointer-drag" data-testid={props.testId}>
            <div
                class="ui-pointer-drag-track"
                role="slider"
                tabindex="0"
                aria-label={props.label}
                aria-valuemin={props.min}
                aria-valuemax={props.max}
                aria-valuenow={shown()}
                aria-valuetext={props.valueText}
                data-focus-id={props.focusId}
                onPointerDown={drag.onPointerDown}
                onPointerMove={drag.onPointerMove}
                onPointerUp={drag.onPointerUp}
                onPointerCancel={drag.onPointerCancel}
                onKeyDown={drag.onKeyDown}
            >
                <svg
                    class="ui-pointer-drag-bar"
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                >
                    <rect
                        class="ui-pointer-drag-rail"
                        width="100"
                        height="8"
                        rx="4"
                    />
                    <rect
                        class="ui-pointer-drag-fill"
                        width={percent()}
                        height="8"
                        rx="4"
                    />
                </svg>
            </div>
            <input
                class="ui-input ui-pointer-drag-value"
                type="number"
                aria-label={props.valueLabel}
                min={props.min}
                max={props.max}
                step={props.step}
                value={props.value}
                onChange={(e) => {
                    const value = exactNumber({ raw: e.currentTarget.value })
                    if (value !== undefined) props.onValue?.(value)
                }}
            />
        </div>
    )
}
