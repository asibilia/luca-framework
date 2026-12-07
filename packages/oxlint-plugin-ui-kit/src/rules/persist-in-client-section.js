import fs from 'node:fs'
import path from 'node:path'

import {
    calleeName,
    filenameOf,
    jsxAttributeName,
    jsxTagName,
    unwrap,
} from '../ast.js'

/**
 * HEURISTIC (warning). `persist` only means something on a route in a
 * client-navigation section (`navigation: { client: "<section>" }`,
 * `packages/ui-kit/docs/ui-kit-page-transitions.md`, owner decision "Named sections"): a
 * persisted island or page model survives a client navigation *within its
 * section*; on a full-load route every navigation is a new document and
 * `persist` does nothing.
 *
 * - `<Island of={...} persist>` in a route's page module (the file a
 *   route's `page: lazyPage(() => import("./x-page.tsx"))` names) whose
 *   route is not in a client section (no `navigation: { client }`, or a
 *   prerendered route);
 * - `definePageModel({ persist: true })` when the route table has no
 *   client section at all (which pages use a page model is not visible to
 *   a lint, so only that case is certain).
 *
 * The route table is the nearest `routes.ts` at or above the file's
 * folder, up to `src/` (the app's `src/routes.ts`; option
 * `routeTable`: a path from the working directory), read as text: each
 * top-level entry of `routes = { ... }` with its `import("...")`, `render`
 * and `navigation: { client: "..." }`. Files that are not a route's page
 * (shared views, island modules) are not checked.
 */

const tableCache = new Map()

/** The nearest `routes.ts` at or above `filename`'s folder, up to the enclosing `src/` (inclusive), or undefined. */
const findRouteTable = (filename) => {
    let dir = path.dirname(filename)
    while (dir && dir !== path.dirname(dir)) {
        const candidate = path.join(dir, 'routes.ts')
        if (fs.existsSync(candidate)) return candidate
        if (path.basename(dir) === 'src') return undefined
        dir = path.dirname(dir)
    }
    return undefined
}

/** Top-level `{ ... }` property chunks of the object literal starting at `open` (strings and comments skipped). */
const topLevelChunks = (code, open) => {
    const chunks = []
    let depth = 0
    let start = open + 1
    for (let i = open; i < code.length; i += 1) {
        const c = code[i]
        if (c === '/' && code[i + 1] === '/') {
            i = code.indexOf('\n', i)
            if (i === -1) break
            continue
        }
        if (c === '/' && code[i + 1] === '*') {
            i = code.indexOf('*/', i + 2) + 1
            if (i === 0) break
            continue
        }
        if (c === '"' || c === "'" || c === '`') {
            for (i += 1; i < code.length && code[i] !== c; i += 1)
                if (code[i] === '\\') i += 1
            continue
        }
        if (c === '{' || c === '(' || c === '[') depth += 1
        else if (c === '}' || c === ')' || c === ']') {
            depth -= 1
            if (depth === 0) {
                chunks.push(code.slice(start, i))
                break
            }
        } else if (c === ',' && depth === 1) {
            chunks.push(code.slice(start, i))
            start = i + 1
        }
    }
    return chunks
}

/**
 * The route table as `{ pages: Map<absolute page file, section | null>, anySection }`.
 * Cached per file per process.
 */
const readRouteTable = (tableFile) => {
    if (tableCache.has(tableFile)) return tableCache.get(tableFile)
    const out = { pages: new Map(), anySection: false }
    let code = ''
    try {
        code = fs.readFileSync(tableFile, 'utf8')
    } catch {
        tableCache.set(tableFile, out)
        return out
    }
    const at = /\broutes\s*=\s*\{/.exec(code)
    if (at) {
        for (const chunk of topLevelChunks(code, at.index + at[0].length - 1)) {
            const spec = /\bimport\s*\(\s*["']([^"']+)["']/.exec(chunk)?.[1]
            const render = /\brender\s*:\s*["'](\w+)["']/.exec(chunk)?.[1]
            const client =
                /\bnavigation\s*:\s*\{\s*client\s*:\s*["']([^"']+)["']/.exec(
                    chunk
                )?.[1]
            const section =
                client !== undefined && render === 'ssr' ? client : null
            if (section !== null) out.anySection = true
            if (!spec?.startsWith('.')) continue
            const base = path.resolve(path.dirname(tableFile), spec)
            for (const ext of ['', '.tsx', '.ts']) {
                if (
                    fs.existsSync(base + ext) &&
                    fs.statSync(base + ext).isFile()
                ) {
                    out.pages.set(base + ext, section)
                    break
                }
            }
        }
    }
    tableCache.set(tableFile, out)
    return out
}

export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                '(Heuristic) `persist` (islands, page models) only on routes in a client-navigation section; elsewhere every navigation is a full load.',
        },
        messages: {
            islandOnDocumentRoute:
                '`persist` does nothing here: this page\'s route is not in a client-navigation section, so every navigation into or out of it is a full load. Add `navigation: { client: "<section>" }` to its route (SSR only) or drop `persist`.',
            modelWithoutSections:
                '`persist: true` does nothing: no route in the table is in a client-navigation section, so every navigation is a full load. Add `navigation: { client: "<section>" }` to the routes that share this model, or drop `persist`.',
        },
        schema: [
            {
                type: 'object',
                properties: { routeTable: { type: 'string' } },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const filename = filenameOf(context)
        const option = context.options?.[0]?.routeTable
        const tableFile = option
            ? path.resolve(option)
            : findRouteTable(filename)
        if (!tableFile) return {}
        const table = () => readRouteTable(tableFile)
        return {
            JSXAttribute: (attribute) => {
                if (
                    jsxAttributeName(attribute) !== 'persist' ||
                    jsxTagName(attribute.parent) !== 'Island'
                )
                    return
                const pages = table().pages
                const file = path.resolve(filename)
                if (pages.has(file) && pages.get(file) === null) {
                    context.report({
                        node: attribute,
                        messageId: 'islandOnDocumentRoute',
                    })
                }
            },
            CallExpression: (node) => {
                if (calleeName(node.callee) !== 'definePageModel') return
                const spec = unwrap(node.arguments[0])
                if (spec?.type !== 'ObjectExpression') return
                const persist = spec.properties.find(
                    (p) =>
                        p.type === 'Property' &&
                        (p.key.name ?? p.key.value) === 'persist'
                )
                const value = persist && unwrap(persist.value)
                if (
                    value?.type === 'Literal' &&
                    value.value === true &&
                    !table().anySection
                ) {
                    context.report({
                        node: persist,
                        messageId: 'modelWithoutSections',
                    })
                }
            },
        }
    },
}
