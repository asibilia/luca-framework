import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { normalizePath, type Plugin } from 'vite'

/** The app's theme file (its token values), from the app's root. */
export const APP_THEME = 'src/theme.css'

/** The kit's stylesheet, `@alecsibilia/ui-kit/ui/styles.css` (src or dist). */
const KIT_STYLES = normalizePath(
    fileURLToPath(new URL('../ui/styles.css', import.meta.url))
)

/**
 * The kit's `styles.css` with the app's theme `@import`ed last, or
 * `undefined` when `id` is not the kit's stylesheet. `styles.css` holds
 * only `@import`s, so one more at its end is valid CSS and lands after
 * every kit rule: the theme's tokens win. Kit-internal; exported for tests.
 */
export function withAppTheme({
    id,
    code,
    theme,
}: {
    readonly id: string
    readonly code: string
    readonly theme: string
}): string | undefined {
    if (id.split('?')[0] !== KIT_STYLES) return undefined
    return `${code}\n@import ${JSON.stringify(normalizePath(theme))};\n`
}

/**
 * Puts the app's `src/theme.css` into the CSS of every page that uses the
 * kit's parts, right after the kit's own styles (#975). The theme is
 * imported by `src/document.tsx`, which only the server renders, so a
 * build's client CSS never had it: the theme applied only under `vite
 * dev`. Riding in the kit's stylesheet, it is in the same built `.css`
 * file, served from `'self'`, so the CSP is unchanged.
 */
export function appTheme(): Plugin {
    let theme = ''
    return {
        name: 'ui-kit:app-theme',
        enforce: 'pre',
        configResolved(config) {
            const file = resolve(config.root, APP_THEME)
            theme = existsSync(file) ? file : ''
        },
        transform(code, id) {
            if (!theme) return null
            return withAppTheme({ id, code, theme }) ?? null
        },
    }
}
