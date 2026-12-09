import uniq from 'lodash/uniq'

/** The fix intake asks for when a criterion leaves text to guess. */
export const PIN_TEXT = 'pin the exact text'

/** The fix intake asks for when no agent can test a criterion. */
export const UNTESTABLE_TEXT =
    'no agent can check this; move it out of the acceptance criteria'

/** The fix intake asks for when a criterion describes what stays as it is. */
export const UNCHANGED_TEXT =
    "describes behaviour that doesn't change, so no test can fail first; move it out of the acceptance criteria (for example into the ticket's notes)"

/**
 * Angle-bracket placeholder pattern. Outside code spans every match is
 * refused; inside code spans known HTML/SVG tags, PascalCase component tags,
 * and generic type arguments are allowed unless nested inside an attribute
 * string (#872).
 */
const ANGLE_BRACKET = /<[^<>\n]+>/g

/**
 * Non-angle-bracket text that leaves an agent to guess, caught anywhere in a
 * criterion, inside quotes and code spans too (#541).
 */
const PLACEHOLDERS: RegExp[] = [
    /\be\.g\./gi,
    /\betc\./gi,
    /\bTBD\b/g,
    /\bTODO\b/g,
    /\.\.\.|…/g,
    /(?<![\w'-])[NMXY](?![\w'-])/g,
]

/** Asks no agent can test, caught outside code spans only (#541). */
const UNTESTABLE_ASKS: RegExp[] = [
    /\bscreenshots?\b/gi,
    /\bchangesets?\b/gi,
    /\bADR[\s#-]*\d+/g,
]

/**
 * Phrases for behaviour that doesn't change, caught outside code spans only
 * (#653): no test can fail first on them.
 */
const UNCHANGED_PHRASES: RegExp[] = [
    /\bunchanged\b/gi,
    /\bstays? the same\b/gi,
    /\bas (?:today|before)\b/gi,
]

/** Inline code spans: a run of backticks up to the same run. */
const CODE_SPAN = /(`+)[\s\S]*?\1/g

/**
 * Case-sensitive set of WHATWG HTML Living Standard elements (including
 * foreign `math` and `svg` roots) and standard SVG 2 / SVG 1.1 elements.
 * Kept case-sensitive so ALL-CAPS placeholders like `<TEXT>` or `<INPUT>`
 * are still refused (#872).
 */
const HTML_AND_SVG_TAGS: ReadonlySet<string> = new Set(
    [
        // HTML Living Standard (including foreign math and svg roots)
        'a abbr address area article aside audio',
        'b base bdi bdo blockquote body br button',
        'canvas caption cite code col colgroup',
        'data datalist dd del details dfn dialog div dl dt',
        'em embed',
        'fieldset figcaption figure footer form',
        'h1 h2 h3 h4 h5 h6 head header hgroup hr html',
        'i iframe img input ins kbd label legend li link',
        'main map mark math menu meta meter nav noscript',
        'object ol optgroup option output p picture pre progress q',
        'rp rt ruby s samp script search section select selectedcontent',
        'slot small source span strong style sub summary sup svg',
        'table tbody td template textarea tfoot th thead time title tr track',
        'u ul var video wbr',
        // SVG 2 / SVG 1.1 elements not already listed under HTML
        'animate animateMotion animateTransform circle clipPath defs desc ellipse',
        'feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix',
        'feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood',
        'feFuncA feFuncB feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode',
        'feMorphology feOffset fePointLight feSpecularLighting feSpotLight',
        'feTile feTurbulence filter foreignObject g image',
        'line linearGradient marker mask metadata mpath path pattern polygon polyline',
        'radialGradient rect set stop switch symbol text textPath tspan use view',
    ]
        .join(' ')
        .split(' ')
)

const ASCII_LETTER = /[A-Za-z]/
const WHITESPACE = /\s/
const ATTR_NAME_START = /[A-Za-z_]/
const ATTR_NAME_CHAR = /[A-Za-z0-9_:-]/
const UNQUOTED_ATTR_CHAR = /[^\s"'=<>`/{}]/
const PASCAL_CASE_TAG = /^[A-Z][A-Za-z0-9]*(?:\.[A-Z][A-Za-z0-9]*)*$/
const HAS_LOWERCASE = /[a-z]/
const GENERIC_PREFIX = /(?:^|[^\w$])[A-Za-z_$][\w$]*$/

/**
 * True when `index` in a code span sits inside a quoted attribute value of an
 * enclosing open tag (outside JSX `{...}` braces), so `<text>` inside
 * `<input placeholder="<text>">` is still refused as a placeholder (#872).
 */
const isInsideTagAttributeQuote = ({
    code,
    index,
}: {
    code: string
    index: number
}): boolean => {
    let inTag = false
    let quote: '"' | "'" | null = null
    let braceDepth = 0

    for (let i = 0; i < index; i += 1) {
        const ch = code[i] ?? ''
        if (!inTag) {
            if (ch === '<' && ASCII_LETTER.test(code[i + 1] ?? '')) {
                inTag = true
            }
            continue
        }
        if (quote !== null) {
            if (ch === quote) {
                quote = null
            }
            continue
        }
        if (braceDepth > 0) {
            if (ch === '{') {
                braceDepth += 1
            } else if (ch === '}') {
                braceDepth -= 1
            }
            continue
        }
        if (ch === '"' || ch === "'") {
            quote = ch
        } else if (ch === '{') {
            braceDepth = 1
        } else if (ch === '>') {
            inTag = false
        }
    }

    return inTag && quote !== null
}

/** True for known HTML/SVG tags and PascalCase component names (not ALL-CAPS). */
const isAllowedTagName = ({ name }: { name: string }): boolean =>
    HTML_AND_SVG_TAGS.has(name) ||
    (PASCAL_CASE_TAG.test(name) && HAS_LOWERCASE.test(name))

/**
 * End index (exclusive) of a non-empty balanced `{...}` JSX expression
 * starting at `start`, or `-1` when unbalanced or empty.
 */
const scanBraceExpression = ({
    text,
    start,
}: {
    text: string
    start: number
}): number => {
    let depth = 0
    let quote: '"' | "'" | '`' | null = null

    for (let i = start; i < text.length; i += 1) {
        const ch = text[i] ?? ''
        if (quote !== null) {
            if (ch === '\\') {
                i += 1
            } else if (ch === quote) {
                quote = null
            }
            continue
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            quote = ch
        } else if (ch === '{') {
            depth += 1
        } else if (ch === '}') {
            depth -= 1
            if (depth === 0) {
                return text.slice(start + 1, i).trim().length > 0 ? i + 1 : -1
            }
        }
    }

    return -1
}

/** True when `attrs` is a valid HTML/JSX attribute list (with optional trailing `/`). */
const isValidTagAttributes = ({ attrs }: { attrs: string }): boolean => {
    const len = attrs.length
    let i = 0

    while (i < len) {
        while (i < len && WHITESPACE.test(attrs[i] ?? '')) {
            i += 1
        }
        if (i === len) {
            return true
        }
        if (attrs[i] === '/') {
            return i === len - 1
        }
        if (!ATTR_NAME_START.test(attrs[i] ?? '')) {
            return false
        }
        i += 1
        while (i < len && ATTR_NAME_CHAR.test(attrs[i] ?? '')) {
            i += 1
        }
        const afterName = i
        while (i < len && WHITESPACE.test(attrs[i] ?? '')) {
            i += 1
        }
        if (i < len && attrs[i] === '=') {
            i += 1
            while (i < len && WHITESPACE.test(attrs[i] ?? '')) {
                i += 1
            }
            if (i === len) {
                return false
            }
            const valueStart = attrs[i] ?? ''
            if (valueStart === '"' || valueStart === "'") {
                const close = attrs.indexOf(valueStart, i + 1)
                if (close === -1) {
                    return false
                }
                i = close + 1
            } else if (valueStart === '{') {
                const end = scanBraceExpression({ text: attrs, start: i })
                if (end === -1) {
                    return false
                }
                i = end
            } else {
                const start = i
                while (i < len && UNQUOTED_ATTR_CHAR.test(attrs[i] ?? '')) {
                    i += 1
                }
                if (i === start) {
                    return false
                }
            }
            if (
                i < len &&
                !WHITESPACE.test(attrs[i] ?? '') &&
                attrs[i] !== '/'
            ) {
                return false
            }
        } else if (i === afterName && i < len && attrs[i] !== '/') {
            return false
        }
    }

    return true
}

/** True when an angle-bracket match is a valid HTML, SVG, or PascalCase tag. */
const isAllowedTag = ({ match }: { match: string }): boolean => {
    const inner = match.slice(1, -1)
    if (inner.startsWith('/')) {
        const closing = /^\/([^\s/]+)\s*$/.exec(inner)
        return closing !== null && isAllowedTagName({ name: closing[1] ?? '' })
    }
    const open = /^([^\s/]+)([\s\S]*)$/.exec(inner)
    if (open === null) {
        return false
    }
    const name = open[1] ?? ''
    const rest = open[2] ?? ''
    if (!isAllowedTagName({ name })) {
        return false
    }
    if (rest === '' || /^\s*\/$/.test(rest)) {
        return true
    }
    if (!WHITESPACE.test(rest[0] ?? '')) {
        return false
    }
    return isValidTagAttributes({ attrs: rest })
}

/**
 * Full tag slice starting at `start` in `code` when an earlier `>` inside an
 * attribute quote or JSX `{...}` expression (such as `=>`) cut `ANGLE_BRACKET`
 * short, or `null` when no complete single-line tag closes.
 */
const extractFullTag = ({
    code,
    start,
}: {
    code: string
    start: number
}): string | null => {
    if (code[start] !== '<') {
        return null
    }
    let quote: '"' | "'" | null = null
    let braceDepth = 0
    let braceQuote: '"' | "'" | '`' | null = null

    for (let i = start + 1; i < code.length; i += 1) {
        const ch = code[i] ?? ''
        if (ch === '\n') {
            return null
        }
        if (quote !== null) {
            if (ch === quote) {
                quote = null
            }
            continue
        }
        if (braceDepth > 0) {
            if (braceQuote !== null) {
                if (ch === '\\') {
                    i += 1
                } else if (ch === braceQuote) {
                    braceQuote = null
                }
                continue
            }
            if (ch === '"' || ch === "'" || ch === '`') {
                braceQuote = ch
            } else if (ch === '{') {
                braceDepth += 1
            } else if (ch === '}') {
                braceDepth -= 1
            }
            continue
        }
        if (ch === '"' || ch === "'") {
            quote = ch
        } else if (ch === '{') {
            braceDepth = 1
        } else if (ch === '<') {
            return null
        } else if (ch === '>') {
            return code.slice(start, i + 1)
        }
    }

    return null
}

/**
 * True when an angle-bracket match inside a code span is a legitimate tag or
 * generic type rather than a placeholder (#872).
 */
const isAllowedCodeAngleBracket = ({
    code,
    match,
    index,
}: {
    code: string
    match: string
    index: number
}): boolean => {
    if (isInsideTagAttributeQuote({ code, index })) {
        return false
    }
    if (isAllowedTag({ match })) {
        return true
    }
    const fullTag = extractFullTag({ code, start: index })
    if (
        fullTag !== null &&
        fullTag.length > match.length &&
        isAllowedTag({ match: fullTag })
    ) {
        return true
    }
    return GENERIC_PREFIX.test(code.slice(0, index))
}

/**
 * Every placeholder angle-bracket match in `text`, in order: all matches in
 * prose outside code spans, and matches inside code spans that aren't allowed
 * HTML/SVG tags, PascalCase component tags, or generic types (#872).
 */
const angleBracketPlaceholders = ({ text }: { text: string }): string[] => {
    const matches: string[] = []
    let cursor = 0

    for (const span of text.matchAll(CODE_SPAN)) {
        const start = span.index ?? 0
        const prose = text.slice(cursor, start)
        for (const [match] of prose.matchAll(ANGLE_BRACKET)) {
            matches.push(match)
        }
        const fenceLength = span[1]?.length ?? 0
        const code = span[0].slice(fenceLength, span[0].length - fenceLength)
        for (const hit of code.matchAll(ANGLE_BRACKET)) {
            const match = hit[0]
            const index = hit.index ?? 0
            if (!isAllowedCodeAngleBracket({ code, match, index })) {
                matches.push(match)
            }
        }
        cursor = start + span[0].length
    }

    const trailing = text.slice(cursor)
    for (const [match] of trailing.matchAll(ANGLE_BRACKET)) {
        matches.push(match)
    }

    return matches
}

/** Every match of `patterns` in `text`, in pattern order, once each. */
const found = ({
    text,
    patterns,
}: {
    text: string
    patterns: RegExp[]
}): string[] =>
    uniq(
        patterns.flatMap((pattern) =>
            [...text.matchAll(pattern)].map(([match]) => match)
        )
    )

/** `text` as a markdown code span, fenced past any backticks inside it. */
const asCode = (text: string): string => {
    const longest = Math.max(
        0,
        ...[...text.matchAll(/`+/g)].map(([run]) => run.length)
    )
    const fence = '`'.repeat(longest + 1)
    return longest === 0
        ? `${fence}${text}${fence}`
        : `${fence} ${text} ${fence}`
}

/**
 * Intake's problems with one ticket's acceptance criteria: a placeholder
 * anywhere in a criterion (allowing known HTML/SVG tags, PascalCase component
 * tags, and generic type arguments inside code spans unless nested in an
 * attribute string, #872), an untestable ask (a screenshot, a changeset,
 * an ADR number) outside its code spans, or, outside its code spans, words
 * for behaviour that doesn't change ("unchanged", "stays the same", "as
 * today", "as before"), once per criterion. Each problem names the ticket,
 * quotes the criterion, and says what to do. Pure. Empty when all are clean.
 *
 * @example
 * criteriaProblems({ ticket: 12, criteria: [{ id: 'AC1', text: 'Retries N times' }] })
 * // ['Acceptance criterion AC1 of #12 leaves text to guess (`N`): pin the exact text. It reads: `Retries N times`']
 */
export const criteriaProblems = ({
    ticket,
    criteria,
}: {
    ticket: number
    criteria: { id: string; text: string }[]
}): string[] =>
    criteria.flatMap(({ id, text }) => {
        const named = `Acceptance criterion ${id} of #${ticket}`
        const quoted = `It reads: ${asCode(text)}`
        const placeholders = uniq([
            ...angleBracketPlaceholders({ text }),
            ...found({ text, patterns: PLACEHOLDERS }),
        ])
        const prose = text.replace(CODE_SPAN, ' ')
        const asks = found({ text: prose, patterns: UNTESTABLE_ASKS })
        const unchanged =
            found({ text: prose, patterns: UNCHANGED_PHRASES }).length > 0
        return [
            ...(placeholders.length === 0
                ? []
                : [
                      `${named} leaves text to guess (${placeholders.map(asCode).join(', ')}): ${PIN_TEXT}. ${quoted}`,
                  ]),
            ...(asks.length === 0
                ? []
                : [
                      `${named} asks for ${asks.map(asCode).join(', ')}: ${UNTESTABLE_TEXT}. ${quoted}`,
                  ]),
            ...(unchanged ? [`${named} ${UNCHANGED_TEXT}. ${quoted}`] : []),
        ]
    })
