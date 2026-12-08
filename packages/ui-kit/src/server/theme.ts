import { sessionCookieSpec } from './session.ts'

import { THEME_COOKIE, type ThemeChoice } from '../logic/theme.ts'

/** A year, in seconds: how long a `light` or `dark` choice is kept. */
const THEME_MAX_AGE_SECONDS = 31_536_000

/**
 * `Set-Cookie` for the visitor's theme (`ui_theme`): `light` or `dark` for
 * a year, or `auto` to clear it. `url` decides only `Secure`, as for the
 * session cookie. Never `HttpOnly`. Set it from a mutation through
 * `ResponseCookies`, so the choice works with JS off.
 *
 * @example
 * ```ts
 * yield* cookies.set(themeCookie({ url: requestUrl(), theme: 'dark' }))
 * ```
 */
export function themeCookie({
    url,
    theme,
}: {
    readonly url: URL
    readonly theme: ThemeChoice
}): string {
    const { secure } = sessionCookieSpec(url)
    const value = theme === 'auto' ? '' : theme
    const maxAge = theme === 'auto' ? 0 : THEME_MAX_AGE_SECONDS
    const parts = [
        `${THEME_COOKIE}=${value}`,
        'Path=/',
        `Max-Age=${maxAge}`,
        'SameSite=Lax',
    ]
    if (secure) parts.push('Secure')
    return parts.join('; ')
}
