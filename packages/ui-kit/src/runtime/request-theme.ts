import { themeOfCookieHeader } from '../logic/theme.ts'

/**
 * The visitor's theme from a request event's `ui_theme` cookie, for
 * `DocumentShell` (which may not import `/server`, and `runtime/` may not
 * import Solid, so the shell passes Solid's `getRequestEvent()`): `light`,
 * `dark`, or `undefined` with no choice or no request event (a prerendered
 * page).
 */
export function requestTheme({
    event,
}: {
    readonly event: { readonly request: Request } | undefined
}): 'light' | 'dark' | undefined {
    if (!event) return undefined
    return themeOfCookieHeader(event.request.headers.get('cookie'))
}
