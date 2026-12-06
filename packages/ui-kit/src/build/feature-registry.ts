/**
 * Text edits to an app's registries for `ui-kit feature <name> --add` and
 * `--remove`: the island table (`src/islands.ts`), the route table
 * (`src/routes.ts`) and the feature list (`settings["ui-kit"].features` in
 * `.oxlintrc.json`).
 *
 * The tables are TypeScript object literals, so an edit is made only where
 * the shape is the one the kit documents (`defineIslands({ ... })`,
 * `export const routes = { ... }`, a `"features": [ ... ]` array of
 * strings). Anywhere else the edit returns `undefined` and the caller
 * prints the change for the user to make by hand. The scanner skips
 * strings, template literals and comments; it does not parse TypeScript.
 */

/** One top-level property of an object literal, by character range. */
export interface ObjectEntry {
    /** The property name (`planner`, `NotFound`), or '' when not a plain key. */
    readonly key: string
    /** Start of the entry's text: just after the `{` or the previous comma. */
    readonly start: number
    /** End of the entry's text: just after its comma, or after its last character. */
    readonly end: number
    /** The entry's text, leading whitespace and comments included. */
    readonly text: string
}

/** An object literal found in a source file. */
export interface ObjectLiteral {
    /** Index of the `{`. */
    readonly open: number
    /** Index of the matching `}`. */
    readonly close: number
    readonly entries: readonly ObjectEntry[]
}

/** Skip a string, template literal or comment starting at `i`; the index after it, or `i`. */
function skipOpaque(source: string, i: number): number {
    const ch = source[i]
    if (ch === '/' && source[i + 1] === '/') {
        const end = source.indexOf('\n', i)
        return end === -1 ? source.length : end
    }
    if (ch === '/' && source[i + 1] === '*') {
        const end = source.indexOf('*/', i + 2)
        return end === -1 ? source.length : end + 2
    }
    if (ch === "'" || ch === '"' || ch === '`') {
        let j = i + 1
        while (j < source.length && source[j] !== ch) {
            j += source[j] === '\\' ? 2 : 1
        }
        return j + 1
    }
    return i
}

const KEY =
    /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*([A-Za-z_$][\w$]*|'[^']*'|"[^"]*")\s*:/

const keyOf = (text: string): string => {
    const match = KEY.exec(text)
    return match?.[1]?.replace(/^['"]|['"]$/g, '') ?? ''
}

/** The object literal whose `{` is at `open`, split into its top-level entries. */
export function objectLiteralAt({
    source,
    open,
}: {
    readonly source: string
    readonly open: number
}): ObjectLiteral | undefined {
    if (source[open] !== '{') return undefined
    const entries: ObjectEntry[] = []
    let depth = 0
    let start = open + 1
    let i = open
    const push = (end: number) => {
        const text = source.slice(start, end)
        if (text.trim() !== '')
            entries.push({ key: keyOf(text), start, end, text })
        start = end
    }
    while (i < source.length) {
        const skipped = skipOpaque(source, i)
        if (skipped !== i) {
            i = skipped
            continue
        }
        const ch = source[i]
        if (ch === '{' || ch === '(' || ch === '[') depth += 1
        else if (ch === '}' || ch === ')' || ch === ']') {
            depth -= 1
            if (depth === 0) {
                // The last entry, without a trailing comma: up to its last character.
                const tail = source.slice(start, i)
                push(start + tail.trimEnd().length)
                return { open, close: i, entries }
            }
        } else if (ch === ',' && depth === 1) push(i + 1)
        i += 1
    }
    return undefined
}

/** The object literal right after the first match of `anchor` (a regex ending at its `{`). */
export function findObjectLiteral({
    source,
    anchor,
}: {
    readonly source: string
    readonly anchor: RegExp
}): ObjectLiteral | undefined {
    const match = anchor.exec(source)
    if (!match) return undefined
    return objectLiteralAt({
        source,
        open: match.index + match[0].length - 1,
    })
}

/** `defineIslands({` in `src/islands.ts`. */
export const ISLAND_TABLE = /defineIslands\s*\(\s*\{/
/** `export const routes = {` in `src/routes.ts`. */
export const ROUTE_TABLE = /export\s+const\s+routes\b[^=]*=\s*\{/

/** The indentation of the table's entries (the first entry's), or four spaces. */
const indentOf = (table: ObjectLiteral): string =>
    /\n([ \t]*)\S/.exec(table.entries[0]?.text ?? '')?.[1] ?? '    '

/**
 * Add an entry to a table. `entry` is written at the table's indentation
 * (its lines relative to that), before the entry named `before` when there
 * is one (the route table's `NotFound`), else at the end. `undefined` when
 * the table is not found or already has `key`.
 */
export function addTableEntry({
    source,
    anchor,
    key,
    entry,
    before,
}: {
    readonly source: string
    readonly anchor: RegExp
    readonly key: string
    readonly entry: string
    readonly before?: string
}): string | undefined {
    const table = findObjectLiteral({ source, anchor })
    if (!table || table.entries.some((e) => e.key === key)) return undefined
    const indent = indentOf(table)
    const text = entry
        .trimEnd()
        .split('\n')
        .map((line) => (line === '' ? line : indent + line))
        .join('\n')
    const next = table.entries.find((e) => e.key === before)
    if (next) {
        return `${source.slice(0, next.start)}\n${text}${source.slice(next.start)}`
    }
    const last = table.entries.at(-1)
    const at = last ? last.end : table.open + 1
    const comma = last && !last.text.trimEnd().endsWith(',') ? ',' : ''
    return `${source.slice(0, at)}${comma}\n${text}${source.slice(at)}`
}

/** The keys of a table's entries whose text matches `test` (e.g. imports a removed file). */
export function tableKeys({
    source,
    anchor,
    test,
}: {
    readonly source: string
    readonly anchor: RegExp
    readonly test: (text: string) => boolean
}): string[] {
    const table = findObjectLiteral({ source, anchor })
    return table
        ? table.entries.filter((e) => test(e.text)).map((e) => e.key)
        : []
}

/** Drop every entry of a table whose text matches `test`; `undefined` when none does. */
export function removeTableEntries({
    source,
    anchor,
    test,
}: {
    readonly source: string
    readonly anchor: RegExp
    readonly test: (text: string) => boolean
}): string | undefined {
    const table = findObjectLiteral({ source, anchor })
    const drop = table?.entries.filter((e) => test(e.text)) ?? []
    if (drop.length === 0) return undefined
    return drop
        .toReversed()
        .reduce((text, e) => text.slice(0, e.start) + text.slice(e.end), source)
}

const FEATURES = /("features"\s*:\s*)\[([^\]]*)\]/

/** The feature list in an `.oxlintrc.json` (`settings["ui-kit"].features`), or `undefined`. */
export function readFeatures(config: string): string[] | undefined {
    const match = FEATURES.exec(config)
    if (!match) return undefined
    return [...(match[2] ?? '').matchAll(/"([^"]*)"/g)].map((m) => m[1] ?? '')
}

/**
 * The `.oxlintrc.json` text with its feature list changed by `change`
 * (kept A to Z when it was), written one name per line as before.
 * `undefined` when there is no list or nothing changes.
 */
export function editFeatures({
    config,
    change,
}: {
    readonly config: string
    readonly change: (features: readonly string[]) => readonly string[]
}): string | undefined {
    const match = FEATURES.exec(config)
    const features = readFeatures(config)
    if (!match || !features) return undefined
    const wasSorted = features.every((f, i) => i === 0 || features[i - 1]! <= f)
    const changed = change(features)
    const next = wasSorted ? changed.toSorted() : changed
    if (next.join('\n') === features.join('\n')) return undefined
    const lineStart = config.lastIndexOf('\n', match.index) + 1
    const indent = /^[ \t]*/.exec(config.slice(lineStart))?.[0] ?? ''
    const multiline = (match[2] ?? '').includes('\n')
    const body =
        next.length === 0
            ? '[]'
            : multiline
              ? `[\n${next.map((f) => `${indent}    "${f}"`).join(',\n')}\n${indent}]`
              : `[${next.map((f) => `"${f}"`).join(', ')}]`
    return (
        config.slice(0, match.index) +
        match[1] +
        body +
        config.slice(match.index + match[0].length)
    )
}
