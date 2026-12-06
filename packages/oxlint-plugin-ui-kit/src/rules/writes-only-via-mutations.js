import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import {
    hasDirective,
    isTypeOnlyImport,
    memberPropertyName,
    moduleSourceVisitor,
} from '../ast.js'

/**
 * Writes go through the mutation registry (framework rules, "Data and
 * errors": writes mirror reads). Two holes are closed:
 *
 * 1. Server functions are reached only through registries. A runtime import
 *    of a `"use server"` module (a `*.server.ts` file, a file in
 *    `src/server/functions/`, or a file whose prologue or any function body
 *    starts with the `"use server"` directive) is reported, except from a
 *    `*.queries.ts` / `*.mutations.ts` registry (or any file in
 *    `src/queries/` / `src/mutations/`), or from a `"use server"` /
 *    `*.server.ts` file itself (server internals). Commands receive the registry, and
 *    views read through `<Query>`, so a view or a Commands file never
 *    holds a raw server function. Type-only imports are fine.
 * 2. `perform` is kit-internal: app code may not read `ctx.perform` (any
 *    `.perform` member), destructure `{ perform }`, or import `perform`.
 *    App Commands only `mutate(...)` / `Refetch(...)`.
 *
 * The directive check reads the imported file from disk (relative imports
 * only; `.ts`, `.tsx`, `.js`, `/index.ts` are tried). A server module
 * reached through a package name or a re-export from a plain file is not
 * seen by name; keep server functions in `*.server.ts` files.
 */
const REGISTRY = /\.(?:queries|mutations)\.tsx?$|\/src\/(?:queries|mutations)\//
const FUNCTIONS_FOLDER = /\/src\/server\/functions\//
const SERVER_FILE = /\.server(?:\.[cm]?[jt]sx?)?$/
const DIRECTIVE_LINE = /^\s*(["'])use server\1\s*;?\s*$/m
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '/index.ts', '/index.tsx']

const directiveCache = new Map()

/** Does the file at `path` hold a `"use server"` directive (file- or function-level)? */
const fileUsesServer = (path) => {
    if (directiveCache.has(path)) return directiveCache.get(path)
    let result = false
    try {
        result = DIRECTIVE_LINE.test(readFileSync(path, 'utf8'))
    } catch {
        result = false
    }
    directiveCache.set(path, result)
    return result
}

const resolveRelative = (from, source) => {
    const base = resolve(dirname(from), source.replace(/\?.*$/, ''))
    for (const ext of EXTENSIONS) {
        const candidate = base + ext
        if (existsSync(candidate) && statSync(candidate).isFile())
            return candidate
    }
    return undefined
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'App code reaches `"use server"` modules only from `*.queries.ts` / `*.mutations.ts` registries, and never uses the kit-internal `perform`.',
        },
        messages: {
            serverImport:
                '`{{source}}` is a `"use server"` module. Only `*.queries.ts` / `*.mutations.ts` registries import server functions; read through a query registry (`<Query>`) and write through a mutation registry (`mutate(...)`).',
            perform:
                '`perform` is kit-internal. Command handlers only `mutate({ mutation: registry.key, input, toMessage })` or `Refetch(registry.key)`, so every write goes through the mutation registry and invalidates its queries.',
        },
        schema: [],
    },
    create(context) {
        const filename =
            context.physicalFilename ??
            context.filename ??
            context.getFilename?.() ??
            ''
        const posixName = filename.replaceAll('\\', '/')
        let exempt =
            REGISTRY.test(posixName) ||
            SERVER_FILE.test(posixName) ||
            FUNCTIONS_FOLDER.test(posixName)
        const checkImport = (node, source) => {
            if (exempt || typeof source !== 'string' || isTypeOnlyImport(node))
                return
            // `?raw` / `?url` imports are the file's text or URL, not its code.
            if (/\?(?:raw|url)$/.test(source)) return
            if (SERVER_FILE.test(source.replace(/\?.*$/, ''))) {
                return context.report({
                    node,
                    messageId: 'serverImport',
                    data: { source },
                })
            }
            if (!source.startsWith('.')) return
            const target = resolve(dirname(filename), source).replaceAll(
                '\\',
                '/'
            )
            if (FUNCTIONS_FOLDER.test(target)) {
                return context.report({
                    node,
                    messageId: 'serverImport',
                    data: { source },
                })
            }
            const path = resolveRelative(filename, source)
            if (path !== undefined && fileUsesServer(path)) {
                context.report({
                    node,
                    messageId: 'serverImport',
                    data: { source },
                })
            }
        }
        const reportPerform = (node) =>
            context.report({ node, messageId: 'perform' })
        return {
            Program: (program) => {
                if (hasDirective(program.body, 'use server')) exempt = true
                else if (!exempt && fileUsesServer(filename)) exempt = true
            },
            ...moduleSourceVisitor(checkImport),
            MemberExpression: (node) => {
                if (memberPropertyName(node) === 'perform')
                    reportPerform(node.property)
            },
            ObjectPattern: (node) => {
                for (const p of node.properties) {
                    if (
                        p.type === 'Property' &&
                        !p.computed &&
                        p.key.type === 'Identifier' &&
                        p.key.name === 'perform'
                    )
                        reportPerform(p.key)
                }
            },
            ImportSpecifier: (node) => {
                const imported = node.imported?.name ?? node.imported?.value
                if (imported === 'perform') reportPerform(node)
            },
        }
    },
}
