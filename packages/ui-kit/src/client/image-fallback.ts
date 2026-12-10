/**
 * The island client's half of `Image`'s `fallback`: a picture in an
 * `.ui-image-frame` that fails to load marks its frame
 * `data-ui-image="failed"`, and CSS then draws the panel and label instead.
 * A later `load` (the same `<img>` given a new `src`) clears the mark. This
 * is the kit's one DOM write outside Solid's render (`ui-kit-rules.md`):
 * no inline handler can do it under the CSP.
 */

/** The frame's attribute and its one value. */
export const IMAGE_STATE_ATTRIBUTE = 'data-ui-image'
export const IMAGE_FAILED = 'failed'

/** The `.ui-image-frame` an `<img>` sits directly in, if it does. */
function frameOf(target: EventTarget | null): Element | null {
    if (!(target instanceof Element) || target.tagName !== 'IMG') return null
    const frame = target.parentElement
    return frame?.classList.contains('ui-image-frame') ? frame : null
}

/** Whether an `<img>` has finished and has no picture (it failed before we listened). */
function alreadyFailed(img: HTMLImageElement): boolean {
    return (
        img.complete &&
        img.naturalWidth === 0 &&
        img.getAttribute('src') !== null
    )
}

/**
 * Starts watching `root` for framed pictures that fail: a capture-phase
 * `error` listener (image errors don't bubble), a sweep for pictures that
 * failed before it started, and a `load` listener that clears the mark.
 * Returns a function that stops watching.
 *
 * @example
 * ```ts
 * const stop = watchImageFallbacks(document)
 * ```
 */
export function watchImageFallbacks(root: Document): () => void {
    const onError = (event: Event) =>
        frameOf(event.target)?.setAttribute(IMAGE_STATE_ATTRIBUTE, IMAGE_FAILED)
    const onLoad = (event: Event) =>
        frameOf(event.target)?.removeAttribute(IMAGE_STATE_ATTRIBUTE)
    root.addEventListener('error', onError, true)
    root.addEventListener('load', onLoad, true)
    for (const img of root.querySelectorAll<HTMLImageElement>(
        '.ui-image-frame > img'
    ))
        if (alreadyFailed(img))
            frameOf(img)?.setAttribute(IMAGE_STATE_ATTRIBUTE, IMAGE_FAILED)
    return () => {
        root.removeEventListener('error', onError, true)
        root.removeEventListener('load', onLoad, true)
    }
}
