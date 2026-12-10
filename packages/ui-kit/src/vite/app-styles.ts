import { existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { normalizePath, type Plugin } from 'vite'

/** The app's theme file (its token values), from the app's root. */
export const APP_THEME = 'src/theme.css'

/** The app components' folder, from the app's root. */
export const APP_COMPONENTS = 'src/components'

/** An app component's stylesheet: `<name>.component.css`. */
const COMPONENT_CSS = /\.component\.css$/

/** The kit's stylesheet, `@alecsibilia/ui-kit/ui/styles.css` (src or dist). */
const KIT_STYLES = normalizePath(
    fileURLToPath(new URL('../ui/styles.css', import.meta.url))
)

/**
 * The app's stylesheets that ride in the kit's `styles.css`, in order:
 * every app component's `.component.css` under `src/components/` (sorted
 * by path), then `src/theme.css`, last so its tokens win. Missing files
 * are skipped. Kit-internal; exported for tests.
 */
export function appStyleSheets(root: string): string[] {
    const dir = resolve(root, APP_COMPONENTS)
    const components = existsSync(dir)
        ? readdirSync(dir, { recursive: true, encoding: 'utf8' })
              .filter((file) => COMPONENT_CSS.test(file))
              .map((file) => join(dir, file))
              .toSorted()
        : []
    const theme = resolve(root, APP_THEME)
    return existsSync(theme) ? [...components, theme] : components
}

/**
 * The kit's `styles.css` with the app's `sheets` `@import`ed last, or
 * `undefined` when `id` is not the kit's stylesheet or there is nothing to
 * add. `styles.css` holds only `@import`s, so more at its end are valid
 * CSS and land after every kit rule. Kit-internal; exported for tests.
 */
export function withAppStyles({
    id,
    code,
    sheets,
}: {
    readonly id: string
    readonly code: string
    readonly sheets: readonly string[]
}): string | undefined {
    if (id.split('?')[0] !== KIT_STYLES || sheets.length === 0) return undefined
    const imports = sheets.map(
        (sheet) => `@import ${JSON.stringify(normalizePath(sheet))};\n`
    )
    return `${code}\n${imports.join('')}`
}

/**
 * Puts the app's own CSS into the stylesheet every page links, right after
 * the kit's styles: each app component's `.component.css` (#979), then
 * `src/theme.css` (#975).
 *
 * A build's client CSS holds only what the browser's module graph imports:
 * the islands and the pages. The theme is imported by `src/document.tsx`,
 * and a component the shell (`src/app.tsx`) renders is imported through
 * it, and both only ever run on the server, so their CSS applied under
 * `vite dev` but never shipped. Riding in the kit's stylesheet, they are
 * in the same built `.css` file, served from `'self'`, so the CSP is
 * unchanged. A component a page or island imports also keeps its CSS in
 * that chunk's stylesheet: the same rules twice, harmless.
 *
 * The list is read when the kit's stylesheet is transformed, so a
 * component added under `vite dev` is in the next build.
 */
export function appStyles(): Plugin {
    let root = ''
    return {
        name: 'ui-kit:app-styles',
        enforce: 'pre',
        configResolved(config) {
            root = config.root
        },
        transform(code, id) {
            if (id.split('?')[0] !== KIT_STYLES) return null
            const sheets = appStyleSheets(root)
            return withAppStyles({ id, code, sheets }) ?? null
        },
    }
}
