/**
 * Key and number helpers the kit's slider-like parts share: the drag parts
 * (`PointerDrag`, `ChartHandle`) and the native form controls (`Slider`,
 * `NumberField`).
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

/** `value` kept within `min`..`max`. */
export function clamp({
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
