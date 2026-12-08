/**
 * The kit's one CSS scanner, for its build checks of app stylesheets
 * (`theme-check.ts`, `component-css-check.ts`). It splits CSS text into
 * statements, skipping strings (with their escapes) and parentheses; it
 * parses nothing else.
 */

export interface Statement {
    /** The text before `{` or `;`, whitespace collapsed. */
    readonly prelude: string
    /** The block's inside, or `undefined` for a `;` statement. */
    readonly body: string | undefined
}

/** `css` with its block comments blanked out (an unclosed one runs to the end). */
export const withoutComments = (css: string) =>
    css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ')

/** The index just past the string whose opening quote is at `at`. */
function pastString(text: string, at: number): number {
    const quote = text[at]
    let i = at + 1
    while (i < text.length && text[i] !== quote) {
        i += text[i] === '\\' ? 2 : 1
    }
    return i + 1
}

/** The index of the `}` closing the `{` at `at` (or the text's end). */
function closingBrace(text: string, at: number): number {
    let depth = 0
    for (let i = at; i < text.length; i++) {
        const ch = text[i]
        if (ch === '"' || ch === "'") {
            i = pastString(text, i) - 1
        } else if (ch === '{') {
            depth++
        } else if (ch === '}') {
            depth--
            if (depth === 0) return i
        }
    }
    return text.length
}

const collapse = (text: string) => text.replace(/\s+/g, ' ').trim()

/** The statements of a CSS text: `prelude { body }` or `prelude;`. */
export function statements(text: string): Statement[] {
    const out: Statement[] = []
    let start = 0
    let parens = 0
    let i = 0
    while (i < text.length) {
        const ch = text[i]
        if (ch === '"' || ch === "'") {
            i = pastString(text, i)
            continue
        }
        if (ch === '(') parens++
        else if (ch === ')') parens--
        else if (parens <= 0 && ch === ';') {
            const prelude = collapse(text.slice(start, i))
            out.push({ prelude, body: undefined })
            start = i + 1
        } else if (parens <= 0 && ch === '{') {
            const end = closingBrace(text, i)
            const prelude = collapse(text.slice(start, i))
            out.push({ prelude, body: text.slice(i + 1, end) })
            i = end + 1
            start = i
            continue
        }
        i++
    }
    out.push({ prelude: collapse(text.slice(start)), body: undefined })
    return out.filter((s) => s.body !== undefined || s.prelude !== '')
}

/** Every `;` statement of a CSS text, at any block depth, in order. */
export function leafStatements(text: string): string[] {
    return statements(text).flatMap((statement) =>
        statement.body === undefined
            ? [statement.prelude]
            : leafStatements(statement.body)
    )
}
