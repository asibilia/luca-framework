/**
 * A small HTML parser for `renderHtml`: turns the markup Solid's server
 * renderer writes into a DOM-like tree the role queries can walk, without
 * a DOM library (`happy-dom` is only needed for view probes).
 *
 * It reads well-formed markup: tags, attributes, text, comments (dropped),
 * void elements, and raw text elements (`script`, `style`, `textarea`,
 * `title`). Character references are decoded.
 */
import type { QueryElement, QueryNode } from './role-query.ts'

/** A text node of the parsed tree. */
export interface HtmlText extends QueryNode {
    readonly nodeType: 3
    readonly textContent: string
    readonly childNodes: readonly HtmlNode[]
}

/** An element of the parsed tree, with the few DOM members tests read. */
export interface HtmlElement extends QueryElement {
    readonly nodeType: 1
    readonly tagName: string
    readonly attributes: Readonly<Record<string, string>>
    readonly childNodes: readonly HtmlNode[]
    readonly children: readonly HtmlElement[]
    readonly textContent: string
}

export type HtmlNode = HtmlElement | HtmlText

const VOID = new Set([
    'area',
    'base',
    'br',
    'col',
    'embed',
    'hr',
    'img',
    'input',
    'link',
    'meta',
    'source',
    'track',
    'wbr',
])

const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title'])

const NAMED: Readonly<Record<string, string>> = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    nbsp: ' ',
    quot: '"',
}

/** Decodes the character references Solid's server renderer writes. */
export function decodeEntities(text: string): string {
    return text.replace(
        /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi,
        (whole, ref: string) => {
            if (ref.startsWith('#x') || ref.startsWith('#X')) {
                return String.fromCodePoint(Number.parseInt(ref.slice(2), 16))
            }
            if (ref.startsWith('#')) {
                return String.fromCodePoint(Number.parseInt(ref.slice(1), 10))
            }
            return NAMED[ref.toLowerCase()] ?? whole
        }
    )
}

const TOKEN =
    /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g

const ATTRIBUTE =
    /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

function parseAttributes(source: string): Record<string, string> {
    const out: Record<string, string> = {}
    for (const match of source.matchAll(ATTRIBUTE)) {
        const [, name, double, single, bare] = match
        if (name === undefined) continue
        out[name.toLowerCase()] = decodeEntities(double ?? single ?? bare ?? '')
    }
    return out
}

function makeElement(
    tag: string,
    attributes: Record<string, string>
): HtmlElement & { childNodes: HtmlNode[] } {
    const childNodes: HtmlNode[] = []
    return {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        attributes,
        childNodes,
        get children() {
            return childNodes.filter((n): n is HtmlElement => n.nodeType === 1)
        },
        get textContent() {
            return childNodes.map((n) => n.textContent).join('')
        },
        getAttribute: (name) => attributes[name.toLowerCase()] ?? null,
    }
}

const makeText = (text: string): HtmlText => ({
    nodeType: 3,
    textContent: decodeEntities(text),
    childNodes: [],
})

/**
 * Parses markup into a tree under a root `<body>`-like element.
 *
 * @example
 * parseHtml('<p>Hi <b>there</b></p>').children[0]?.textContent // 'Hi there'
 */
export function parseHtml(html: string): HtmlElement {
    const root = makeElement('body', {})
    const stack = [root]
    const top = () => stack[stack.length - 1] ?? root
    let at = 0
    TOKEN.lastIndex = 0
    for (let match = TOKEN.exec(html); match; match = TOKEN.exec(html)) {
        if (match.index > at) {
            top().childNodes.push(makeText(html.slice(at, match.index)))
        }
        at = TOKEN.lastIndex
        const [whole, closing, opening, attrs] = match
        if (closing !== undefined) {
            const tag = closing.toUpperCase()
            const open = stack.findLastIndex((el) => el.tagName === tag)
            if (open > 0) stack.length = open
            continue
        }
        if (opening === undefined) continue
        const tag = opening.toLowerCase()
        const el = makeElement(tag, parseAttributes(attrs ?? ''))
        top().childNodes.push(el)
        if (RAW_TEXT.has(tag)) {
            const end = html.toLowerCase().indexOf(`</${tag}`, at)
            const stop = end === -1 ? html.length : end
            if (stop > at) el.childNodes.push(makeText(html.slice(at, stop)))
            const close = html.indexOf('>', stop)
            at = close === -1 ? html.length : close + 1
            TOKEN.lastIndex = at
            continue
        }
        if (!VOID.has(tag) && !whole.endsWith('/>')) stack.push(el)
    }
    if (at < html.length) top().childNodes.push(makeText(html.slice(at)))
    return root
}
