import { existsSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

import { calleeName, unwrap } from '../ast.js'

/**
 * HEURISTIC. No hardcoded route paths outside the route table (ported from
 * `@foldkit/oxlint-plugin`'s `no-hardcoded-route-strings`). Navigation goes
 * through route tags and Messages (`Navigated { to: "Architecture" }`);
 * the table (`routes.ts`) is the only place that spells a path, and the
 * kit builds URLs from it.
 *
 * Reported, in app code other than the route table:
 * - a string or template literal that matches a path in the table
 *   (`"/architecture"`, `` `/characters/${id}` `` against
 *   `/characters/:characterId`);
 * - any literal starting with `/` given to a navigation sink: a JSX
 *   `href` / `to` attribute, the first argument of `pushUrl`, `redirect`
 *   or `Response.redirect`, or the `href` of the kit's
 *   `navigate({ href })` (or a first argument of `navigate`).
 *
 * The route table is the nearest `routes.ts` above the linted file (or the
 * `routesFile` option, resolved from the working directory); its paths are
 * read as `path: "<literal>"` entries (the shape
 * `route-table-literal-paths` enforces). The root `/` alone is only
 * reported at a navigation sink (it is also a separator). Limits: a path
 * built by string concatenation, or passed to a sink under another name,
 * is not seen; asset paths (`/favicon.svg`) and non-route endpoints
 * (`/live/feed`, `/_server`) are fine unless given to a navigation sink.
 */
const ROUTES_FILE = 'routes.ts'
const PATH_ENTRY = /\bpath\s*:\s*(["'])(\/[^"'\n]*)\1/g
const SINKS = new Set(['pushUrl', 'navigate', 'redirect'])
/** Sinks that take `{ href }` (the kit's `navigate`). */
const OBJECT_SINKS = new Set(['navigate'])
const JSX_SINKS = new Set(['href', 'to'])

const tableCache = new Map()

const findRoutesFile = (fromDir) => {
    let dir = fromDir
    for (;;) {
        const candidate = join(dir, ROUTES_FILE)
        if (existsSync(candidate) && statSync(candidate).isFile())
            return candidate
        const parent = dirname(dir)
        if (parent === dir) return undefined
        dir = parent
    }
}

/** Route patterns from a routes file: `{ path, regex }` per non-null path. */
const readTable = (file) => {
    const mtime = statSync(file).mtimeMs
    const cached = tableCache.get(file)
    if (cached && cached.mtime === mtime) return cached.routes
    const routes = []
    for (const match of readFileSync(file, 'utf8').matchAll(PATH_ENTRY)) {
        const path = match[2]
        const body = path
            .split('/')
            .map((segment) =>
                segment.startsWith(':')
                    ? '[^/]+'
                    : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            )
            .join('/')
        routes.push({ path, regex: new RegExp(`^${body}$`) })
    }
    tableCache.set(file, { mtime, routes })
    return routes
}

/** Is `node` (a literal) at a navigation sink? */
const isSink = (node) => {
    let target = node
    let parent = target.parent
    while (
        parent &&
        (parent.type === 'TSAsExpression' ||
            parent.type === 'TSSatisfiesExpression')
    ) {
        target = parent
        parent = target.parent
    }
    if (parent?.type === 'JSXAttribute') return JSX_SINKS.has(parent.name?.name)
    if (
        parent?.type === 'JSXExpressionContainer' &&
        parent.parent?.type === 'JSXAttribute'
    ) {
        return JSX_SINKS.has(parent.parent.name?.name)
    }
    if (parent?.type === 'CallExpression' && parent.arguments[0] === target) {
        const name = calleeName(parent.callee)
        return name !== undefined && SINKS.has(name)
    }
    // The kit's object form: `navigate({ href: "/x" })`.
    if (
        parent?.type === 'Property' &&
        parent.value === target &&
        (parent.key?.name ?? parent.key?.value) === 'href'
    ) {
        let object = parent.parent
        let call = object?.parent
        while (
            call &&
            (call.type === 'TSAsExpression' ||
                call.type === 'TSSatisfiesExpression')
        ) {
            object = call
            call = call.parent
        }
        return (
            call?.type === 'CallExpression' &&
            call.arguments[0] === object &&
            OBJECT_SINKS.has(calleeName(call.callee))
        )
    }
    return false
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '(Heuristic) No route path strings outside `routes.ts`: navigate with route tags and Messages, not hardcoded paths.',
        },
        messages: {
            matches:
                '`{{text}}` hardcodes the route path `{{path}}`. Navigate with the route tag (a `Navigated` Message); only `routes.ts` spells paths.',
            sink: '`{{text}}` is a hardcoded path given to navigation. Use a route tag (a `Navigated` Message) so the route table stays the one source of paths.',
        },
        schema: [
            {
                type: 'object',
                properties: { routesFile: { type: 'string' } },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const filename = context.physicalFilename ?? context.filename ?? ''
        if (basename(filename) === ROUTES_FILE) return {}
        const option = context.options?.[0]?.routesFile
        const routesFile = option
            ? resolve(option)
            : findRoutesFile(dirname(resolve(filename)))
        if (routesFile && resolve(routesFile) === resolve(filename)) return {}
        const routes =
            routesFile && existsSync(routesFile) ? readTable(routesFile) : []

        const check = (node, sample, text) => {
            if (!sample.startsWith('/')) return
            const sink = isSink(node)
            const route = routes.find((r) => r.regex.test(sample))
            if (route && (route.path !== '/' || sink)) {
                return context.report({
                    node,
                    messageId: 'matches',
                    data: { text, path: route.path },
                })
            }
            if (sink)
                context.report({ node, messageId: 'sink', data: { text } })
        }

        return {
            Literal: (node) => {
                if (typeof node.value !== 'string') return
                // Import / export sources are module paths, not routes.
                const p = node.parent
                if (
                    p &&
                    (p.type === 'ImportDeclaration' ||
                        p.type === 'ExportNamedDeclaration' ||
                        p.type === 'ExportAllDeclaration' ||
                        p.type === 'ImportExpression') &&
                    p.source === node
                ) {
                    return
                }
                if (p?.type === 'Property' && p.key === node) return
                check(node, node.value, node.value)
            },
            TemplateLiteral: (node) => {
                if (node.parent?.type === 'TaggedTemplateExpression') return
                // Each `${...}` stands for one segment value.
                const sample = node.quasis
                    .map((q) => q.value.cooked ?? q.value.raw)
                    .join('x')
                const text = node.quasis.map((q) => q.value.raw).join('${…}')
                check(unwrap(node), sample, `\`${text}\``)
            },
        }
    },
}
