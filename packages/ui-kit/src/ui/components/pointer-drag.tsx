/** @jsxImportSource @solidjs/web */

import { createSignal, onCleanup, type Element as SolidElement } from 'solid-js'

/** Arrow keys and the direction each one steps the value in. */
const STEP_KEYS: Readonly<Record<string, number>> = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
}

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
 * or `-step`, and the paired number field (`valueLabel`) calls `onValue`
 * with an exact typed value, so keyboards and browser agents can do
 * everything a drag does. Island code only: it keeps browser state.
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
    const [preview, setPreview] = createSignal<number | undefined>(undefined)
    let pointerId: number | undefined
    let captured = false
    let lastX = 0
    let frame: number | undefined

    const shown = () => preview() ?? props.value
    const range = () => Math.max(props.max - props.min, Number.EPSILON)
    const percent = () => {
        const ratio = (shown() - props.min) / range()
        return clamp({ value: ratio * 100, min: 0, max: 100 })
    }
    const at = (track: Element) => {
        const { min, max, step } = props
        return valueAt({ track, x: lastX, min, max, step })
    }

    const stopFrame = () => {
        if (frame !== undefined) cancelAnimationFrame(frame)
        frame = undefined
    }
    const end = (track: Element) => {
        stopFrame()
        if (captured && pointerId !== undefined) {
            try {
                track.releasePointerCapture(pointerId)
            } catch {
                // the browser already released it
            }
        }
        captured = false
        pointerId = undefined
        setPreview(undefined)
    }
    onCleanup(stopFrame)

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
                onPointerDown={(e) => {
                    if (pointerId !== undefined || e.button !== 0) return
                    pointerId = e.pointerId
                    lastX = e.clientX
                    // A synthetic pointer can't be captured; the drag still
                    // runs on the track's own events.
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
                    if (frame !== undefined) return
                    const track = e.currentTarget
                    frame = requestAnimationFrame(() => {
                        frame = undefined
                        if (pointerId !== undefined) setPreview(at(track))
                    })
                }}
                onPointerUp={(e) => {
                    if (e.pointerId !== pointerId) return
                    lastX = e.clientX
                    const value = at(e.currentTarget) ?? props.value
                    end(e.currentTarget)
                    props.onDrop?.(value)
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
                    if (direction === undefined || pointerId !== undefined)
                        return
                    e.preventDefault()
                    props.onStep?.(direction * props.step)
                }}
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
                    const typed = e.currentTarget.value
                    const value = Number(typed)
                    if (typed !== '' && Number.isFinite(value)) {
                        props.onValue?.(value)
                    }
                }}
            />
        </div>
    )
}
