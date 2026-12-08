/**
 * The visitor's light or dark choice: the `ui_theme` cookie and the
 * `applyTheme` kit Command. Import-free, so a `.model.ts` returns the
 * Command like any other, and the server and browser share the parser.
 */

/** The cookie that holds the visitor's choice (`light` or `dark`). */
export const THEME_COOKIE = 'ui_theme'

/**
 * A theme the visitor may pick: `light`, `dark`, or `auto` (follow the
 * system's `prefers-color-scheme`: no cookie, no `data-theme`).
 */
export type ThemeChoice = 'light' | 'dark' | 'auto'

/**
 * The theme in a `Cookie` header's `ui_theme`: `light` or `dark`, or
 * `undefined` for no header, no cookie, or any other value.
 *
 * @example
 * ```ts
 * themeOfCookieHeader('a=1; ui_theme=dark') // 'dark'
 * ```
 */
export function themeOfCookieHeader(
    header: string | null | undefined
): 'light' | 'dark' | undefined {
    if (!header) return undefined
    for (const part of header.split(';')) {
        const eq = part.indexOf('=')
        if (eq < 0 || part.slice(0, eq).trim() !== THEME_COOKIE) continue
        const value = part.slice(eq + 1).trim()
        return value === 'light' || value === 'dark' ? value : undefined
    }
    return undefined
}

/**
 * Sets `data-theme` on the open page's `html` element (`light` or `dark`),
 * or removes it for `auto`. Writes no cookie. Browser only.
 */
export interface ApplyThemeCommand {
    readonly _tag: 'ApplyTheme'
    readonly theme: ThemeChoice
}

/**
 * `ApplyTheme` Command: the open page follows the new choice at once.
 * Return it on the theme mutation's `Ok` (the mutation sets the cookie
 * with `themeCookie`).
 *
 * @example
 * ```ts
 * ThemeSaved: ({ theme }) => [model, [applyTheme({ theme })]]
 * ```
 */
export function applyTheme({
    theme,
}: {
    readonly theme: ThemeChoice
}): ApplyThemeCommand {
    return { _tag: 'ApplyTheme', theme }
}
