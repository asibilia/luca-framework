import { NOT_FOUND_PAGE_LOCAL } from '../logic/path.ts'

/**
 * Attribute `DocumentShell` writes on `html` when a route guard answered the
 * NotFound page for a matched path, so the browser's `currentUrl()` resolves
 * the NotFound route too (and hydration matches the server).
 */
export const NOT_FOUND_PAGE_ATTRIBUTE = 'data-ui-not-found'

/**
 * Whether a request event carries the guard's NotFound marker, for
 * `DocumentShell` (`runtime/` may not import Solid, so the shell passes
 * Solid's `getRequestEvent()`): `''` (an empty attribute), or `undefined`
 * (no attribute).
 */
export function requestNotFoundPage({
    event,
}: {
    readonly event:
        | { readonly locals?: Record<string, unknown> | undefined }
        | undefined
}): '' | undefined {
    return event?.locals?.[NOT_FOUND_PAGE_LOCAL] === true ? '' : undefined
}
