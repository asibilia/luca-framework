import { createSignal, onCleanup, type Accessor } from 'solid-js'

/**
 * The pointer-drag core the kit's drag parts share (`PointerDrag`,
 * `ChartHandle`), and the keys and exact-number parsing every slider-like
 * part uses (`Slider`, `NumberField`).
 */

/** Arrow keys and the direction each one steps a value in: up/right add a step, down/left take one. */
export const STEP_KEYS: Readonly<Record<string, 1 | -1>> = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
}

/** A typed number field's value, or `undefined` while it is empty or not a number. */
export function exactNumber({ raw }: { raw: string }): number | undefined {
    const value = Number(raw)
    return raw.trim() !== '' && Number.isFinite(value) ? value : undefined
}

/** A drag part's step and callbacks: its props, read at each event. */
export interface DragProps<T> {
    readonly step: number
    readonly onStart?: () => void
    readonly onDrop?: (value: T) => void
    readonly onCancel?: () => void
    readonly onStep?: (by: number) => void
}

type PointerOn = PointerEvent & { readonly currentTarget: Element }
type KeyOn = KeyboardEvent & { readonly currentTarget: Element }

/** The dragged element's handlers, and the value shown while a drag runs. */
export interface PointerDragCore<T> {
    /** The value under the pointer (read at most once per animation frame) while dragging, else `undefined`. */
    readonly preview: Accessor<T | undefined>
    readonly onPointerDown: (e: PointerOn) => void
    readonly onPointerMove: (e: PointerOn) => void
    readonly onPointerUp: (e: PointerOn) => void
    readonly onPointerCancel: (e: PointerOn) => void
    readonly onKeyDown: (e: KeyOn) => void
}

/**
 * One pointer drag on one element. The pointer's positions stay here (the
 * preview is read at most once per animation frame), and the part's props
 * are called only when a drag starts (`onStart`), drops (`onDrop`, with the
 * value `at` reads under the pointer, or `fallback()` when it can't) or is
 * cancelled (`onCancel`: Escape, or the browser cancelling the pointer).
 * Arrow keys on the focused element, outside a drag, call `onStep` with
 * `step` or `-step`: a delta, because the model owns the value and its
 * bounds. Call it in the part's body (it registers a cleanup).
 */
export function createPointerDrag<T>({
    props,
    at,
    fallback,
}: {
    readonly props: DragProps<T>
    /** The value under the client point on the dragged element, or `undefined` (not laid out yet). */
    readonly at: (point: {
        readonly el: Element
        readonly clientX: number
        readonly clientY: number
    }) => T | undefined
    readonly fallback: () => T
}): PointerDragCore<T> {
    const [preview, setPreview] = createSignal<T | undefined>(undefined)
    let pointerId: number | undefined
    let captured = false
    let lastX = 0
    let lastY = 0
    let frame: number | undefined

    const read = (el: Element) => at({ el, clientX: lastX, clientY: lastY })
    const track = (e: PointerOn) => {
        lastX = e.clientX
        lastY = e.clientY
    }
    const stopFrame = () => {
        if (frame !== undefined) cancelAnimationFrame(frame)
        frame = undefined
    }
    const end = (el: Element) => {
        stopFrame()
        if (captured && pointerId !== undefined) {
            try {
                el.releasePointerCapture(pointerId)
            } catch {
                // the browser already released it
            }
        }
        captured = false
        pointerId = undefined
        setPreview(() => undefined)
    }
    onCleanup(stopFrame)

    return {
        preview,
        onPointerDown: (e) => {
            if (pointerId !== undefined || e.button !== 0) return
            pointerId = e.pointerId
            track(e)
            // A synthetic pointer can't be captured; the drag still runs on
            // the element's own events.
            try {
                e.currentTarget.setPointerCapture(e.pointerId)
                captured = true
            } catch {
                captured = false
            }
            props.onStart?.()
        },
        onPointerMove: (e) => {
            if (e.pointerId !== pointerId) return
            track(e)
            if (frame !== undefined) return
            const el = e.currentTarget
            frame = requestAnimationFrame(() => {
                frame = undefined
                if (pointerId === undefined) return
                const next = read(el)
                setPreview(() => next)
            })
        },
        onPointerUp: (e) => {
            if (e.pointerId !== pointerId) return
            track(e)
            const value = read(e.currentTarget) ?? fallback()
            end(e.currentTarget)
            props.onDrop?.(value)
        },
        onPointerCancel: (e) => {
            if (e.pointerId !== pointerId) return
            end(e.currentTarget)
            props.onCancel?.()
        },
        onKeyDown: (e) => {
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
        },
    }
}
