import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { loadSecuritySync } from './app-modules.ts'
import { statements, withoutComments } from './css-scan.ts'

/**
 * The app's theme file, `src/theme.css`: its token values and nothing else
 * (the kit's docs/ui-kit-theme*.md tables). A small scanner over the CSS text:
 *
 * - `:root`, `html[data-theme="light"]` and `html[data-theme="dark"]`
 *   blocks (or a comma list of these) of custom properties;
 * - `@media (prefers-color-scheme: light | dark)` blocks of `:root`,
 *   `:root:not([data-theme="light"])` and `:root:not([data-theme="dark"])`
 *   blocks of custom properties;
 * - each custom property a public kit token or `--app-*`;
 * - `@font-face` whose `src` URLs are relative, `data:`, or on a font host;
 * - `@import` of an `https://` URL on a style host.
 *
 * Block comments are ignored; anything else is a problem.
 */

const FILE = 'src/theme.css'

const ONLY =
    'src/theme.css may hold only custom properties, @font-face and @import; found'

const TOP_SELECTORS = new Set([
    ':root',
    'html[data-theme="light"]',
    'html[data-theme="dark"]',
])

const SCHEME_SELECTORS = new Set([
    ':root',
    ':root:not([data-theme="light"])',
    ':root:not([data-theme="dark"])',
])

const SCHEME_MEDIA =
    /^@media\s*\(\s*prefers-color-scheme\s*:\s*(light|dark)\s*\)$/i

const URL_FUNCTION = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s"']*))\s*\)/gi

const QUOTED = /^(?:"([^"]*)"|'([^']*)')/

const SCHEME = /^[a-z][a-z0-9+.-]*:/i

const TOKEN_ROW = /^\| `(--[\w-]+)` \|/gm

/** A selector with its spaces dropped and its quotes made double. */
const selectorKey = (selector: string) =>
    selector.replace(/\s+/g, '').replaceAll("'", '"')

/** Is every selector in the comma list `prelude` one of `allowed`? */
const selectorsIn = (prelude: string, allowed: ReadonlySet<string>) =>
    prelude.split(',').every((s) => allowed.has(selectorKey(s)))

/** The origin of `url`, or `undefined` when it isn't an absolute URL. */
function originOf(url: string): string | undefined {
    try {
        return new URL(url).origin
    } catch {
        return undefined
    }
}

const origins = (hosts: readonly string[]) =>
    new Set(hosts.map((host) => originOf(host) ?? host))

const isHttpsOn = (url: string, allowed: ReadonlySet<string>) =>
    /^https:\/\//i.test(url) && allowed.has(originOf(url) ?? '')

/** Problems of the custom properties in the block `body` of `selector`. */
function declarationProblems({
    selector,
    body,
    publicTokens,
}: {
    readonly selector: string
    readonly body: string
    readonly publicTokens: ReadonlySet<string>
}): string[] {
    return statements(body).flatMap((decl) => {
        if (decl.body !== undefined) {
            return [`${ONLY} "${decl.prelude}" in ${selector}.`]
        }
        const name = decl.prelude.split(':')[0]?.trim() ?? ''
        if (!name.startsWith('--')) {
            return [`${ONLY} "${name}" in ${selector}.`]
        }
        if (publicTokens.has(name) || name.startsWith('--app-')) return []
        return [
            `${FILE} sets ${name}, which is neither a kit token nor --app-*.`,
        ]
    })
}

/** Is a font `url` allowed: relative, `data:`, or on a font host? */
function fontUrlAllowed(url: string, fontHosts: ReadonlySet<string>) {
    if (/^data:/i.test(url)) return true
    if (!SCHEME.test(url) && !url.startsWith('//')) return true
    return isHttpsOn(url, fontHosts)
}

/** Problems of an `@font-face` block: its `src` URLs off the font hosts. */
function fontFaceProblems(body: string, fontHosts: ReadonlySet<string>) {
    return statements(body).flatMap((decl) => {
        if (decl.body !== undefined) {
            return [`${ONLY} "${decl.prelude}" in @font-face.`]
        }
        if (!/^src\s*:/i.test(decl.prelude)) return []
        return [...decl.prelude.matchAll(URL_FUNCTION)]
            .map((m) => m[1] ?? m[2] ?? m[3] ?? '')
            .filter((url) => !fontUrlAllowed(url, fontHosts))
            .map(
                (url) =>
                    `${FILE} loads the font ${url}, which isn't in the app's font hosts (src/security.ts).`
            )
    })
}

/** The URL an `@import` prelude names (`url("x")`, `url(x)` or `"x"`). */
function importUrl(prelude: string): string {
    const rest = prelude.slice('@import'.length).trim()
    URL_FUNCTION.lastIndex = 0
    const inUrl = URL_FUNCTION.exec(rest)
    const match = inUrl?.index === 0 ? inUrl : QUOTED.exec(rest)
    if (!match) return rest
    return match[1] ?? match[2] ?? match[3] ?? ''
}

/** Problems of the rule blocks inside a `prefers-color-scheme` block. */
function schemeProblems(body: string, publicTokens: ReadonlySet<string>) {
    return statements(body).flatMap((rule) => {
        if (
            rule.body === undefined ||
            !selectorsIn(rule.prelude, SCHEME_SELECTORS)
        ) {
            return [`${ONLY} "${rule.prelude}".`]
        }
        const selector = rule.prelude
        return declarationProblems({ selector, body: rule.body, publicTokens })
    })
}

/**
 * Every problem in the theme file `css` (empty when it passes):
 * `publicTokens` are the kit's public tokens, `styleHosts` and
 * `fontHosts` the app's `cspHosts.style` and `cspHosts.font`.
 */
export function themeProblems({
    css,
    publicTokens,
    styleHosts,
    fontHosts,
}: {
    readonly css: string
    readonly publicTokens: readonly string[]
    readonly styleHosts: readonly string[]
    readonly fontHosts: readonly string[]
}): string[] {
    const tokens = new Set(publicTokens)
    const styles = origins(styleHosts)
    const fonts = origins(fontHosts)
    return statements(withoutComments(css)).flatMap(({ prelude, body }) => {
        const lower = prelude.toLowerCase()
        if (body === undefined && lower.startsWith('@import')) {
            const url = importUrl(prelude)
            if (isHttpsOn(url, styles)) return []
            return [
                `${FILE} imports ${url}, which isn't in the app's style hosts (src/security.ts).`,
            ]
        }
        if (body === undefined) return [`${ONLY} "${prelude}".`]
        if (lower === '@font-face') return fontFaceProblems(body, fonts)
        if (SCHEME_MEDIA.test(prelude)) return schemeProblems(body, tokens)
        if (!selectorsIn(prelude, TOP_SELECTORS)) {
            return [`${ONLY} "${prelude}".`]
        }
        return declarationProblems({
            selector: prelude,
            body,
            publicTokens: tokens,
        })
    })
}

/** The theme guides whose tables list the kit's public tokens. */
export const THEME_GUIDES = [
    'ui-kit-theme.md',
    'ui-kit-theme-parts.md',
    'ui-kit-theme-forms.md',
] as const

/** The kit's public tokens: the `Token` column of every theme guide's tables. */
function kitPublicTokens(): string[] {
    return THEME_GUIDES.flatMap((name) => {
        const guide = new URL(`../../docs/${name}`, import.meta.url)
        const text = readFileSync(fileURLToPath(guide), 'utf8')
        return [...text.matchAll(TOKEN_ROW)].map((m) => m[1] ?? '')
    })
}

/** The problems of the app's `src/theme.css` (none without the file). */
export function themeFileProblems(appDir: string): string[] {
    const path = resolve(appDir, FILE)
    if (!existsSync(path)) return []
    const { cspHosts } = loadSecuritySync(appDir)
    return themeProblems({
        css: readFileSync(path, 'utf8'),
        publicTokens: kitPublicTokens(),
        styleHosts: cspHosts.style ?? [],
        fontHosts: cspHosts.font ?? [],
    })
}
