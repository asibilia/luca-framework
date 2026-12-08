import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * An app component's stylesheet, `src/components/name.component.css`: its
 * classes take colors, radii and fonts only from `var()` of a theme token
 * (the kit's docs/ui-kit-rules.md, "App components"). Block comments are
 * ignored; each declaration's value is checked:
 *
 * - no color literal (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or a color
 *   function such as `rgb(` or `oklch(`);
 * - `color`, `background-color`, `border-color`, `outline-color`, `fill`
 *   and `stroke`: one `var()`, `currentColor`, `transparent` or `inherit`;
 * - `border-radius` and `font-family`: one `var()` or `inherit`.
 *
 * Which files import the stylesheet is lint's (`ui-kit/layer-imports`).
 */

const COMPONENTS = 'src/components'

const SUFFIX = '.component.css'

const COLOR_LITERAL =
    /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi

const ONE_VAR = /^var\(\s*--[\w-]+\s*\)$/i

const COLOR_PROPERTIES = new Set([
    'color',
    'background-color',
    'border-color',
    'outline-color',
    'fill',
    'stroke',
])

const COLOR_KEYWORDS = new Set(['currentcolor', 'transparent', 'inherit'])

const SHAPE_PROPERTIES = new Set(['border-radius', 'font-family'])

const DECLARATION = /^([\w-]+)\s*:([\s\S]*)$/

/** The `;`, `{` or `}` separated pieces of `text` that may be declarations. */
function declarations(text: string): string[] {
    const out: string[] = []
    let start = 0
    let parens = 0
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]
        if (ch === '"' || ch === "'") {
            const close = text.indexOf(ch, i + 1)
            i = close === -1 ? text.length : close
        } else if (ch === '(') parens++
        else if (ch === ')') parens--
        else if (ch === '{') {
            start = i + 1
        } else if (parens <= 0 && (ch === ';' || ch === '}')) {
            out.push(text.slice(start, i))
            start = i + 1
        }
    }
    out.push(text.slice(start))
    return out.map((piece) => piece.replace(/\s+/g, ' ').trim())
}

/** Is `value` allowed for the property `name`? */
function valueAllowed(name: string, value: string): boolean {
    if (ONE_VAR.test(value)) return true
    const keyword = value.toLowerCase()
    if (COLOR_PROPERTIES.has(name)) return COLOR_KEYWORDS.has(keyword)
    return keyword === 'inherit'
}

/** Every problem in the component stylesheet `css` at `path`. */
export function componentCssProblems({
    path,
    css,
}: {
    readonly path: string
    readonly css: string
}): string[] {
    const text = css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ')
    return declarations(text).flatMap((piece) => {
        const match = DECLARATION.exec(piece)
        if (!match) return []
        const name = (match[1] ?? '').toLowerCase()
        const value = (match[2] ?? '').replace(/\s*!important$/i, '').trim()
        const literals = [...value.matchAll(COLOR_LITERAL)].map((m) => m[0])
        if (literals.length > 0) {
            return literals.map(
                (literal) =>
                    `${path} uses the color literal ${literal}; use var() of a theme token.`
            )
        }
        const checked = COLOR_PROPERTIES.has(name) || SHAPE_PROPERTIES.has(name)
        if (!checked || valueAllowed(name, value)) return []
        return [
            `${path} sets ${name} to "${value}"; use var() of a theme token.`,
        ]
    })
}

/** The problems of every `src/components/*.component.css` of the app. */
export function componentCssFileProblems(appDir: string): string[] {
    const dir = resolve(appDir, COMPONENTS)
    if (!existsSync(dir)) return []
    return readdirSync(dir)
        .filter((file) => file.endsWith(SUFFIX))
        .sort()
        .flatMap((file) =>
            componentCssProblems({
                path: `${COMPONENTS}/${file}`,
                css: readFileSync(resolve(dir, file), 'utf8'),
            })
        )
}
