// Helpers for `no-public-cache-with-session`: what a public cache policy
// looks like, and which names use the `Session` service, in this file's AST
// or (as text) in the files it imports.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { unwrap } from './ast.js'

export const DEFAULT_HELPERS = [
    'shared',
    'publicCache',
    'edgeCache',
    'sharedCache',
    'cachePublic',
]
export const DEFAULT_RUNNERS = ['runRead']

/** Does a property value's source text (`shared(60, ...)`, `{ _tag: "Shared" }`) read as public? */
export const isPublicPolicyText = (text, helpers) => {
    const call = /^\s*([A-Za-z_$][\w$]*)\s*[<(]/.exec(text)
    if (call && helpers.has(call[1]))
        return !/^\s*[\w$]+\s*(?:<[^>]*>)?\(\s*0\s*[,)]/.test(text)
    return /_tag\s*:\s*["']Shared["']/.test(text)
}

const tableEntryCache = new Map()
/** Source text of `key: <value>` (first line) in `path`, or undefined. */
export const tableEntryText = (path, key) => {
    const mtime = statSync(path).mtimeMs
    const id = `${path}#${key}`
    const cached = tableEntryCache.get(id)
    if (cached && cached.mtime === mtime) return cached.text
    const match = new RegExp(
        `(?:^|[\\s{,])${key.replace(/\$/g, '\\$')}\\s*:\\s*([^\\n]*)`
    ).exec(readFileSync(path, 'utf8'))
    const text = match?.[1]
    tableEntryCache.set(id, { mtime, text })
    return text
}
const PUBLIC_NUMBER_KEYS = new Set([
    'sMaxAge',
    'sMaxage',
    'edgeTtl',
    'sharedMaxAge',
    'maxAge',
    'maxAgeSec',
])
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '/index.ts']

const CACHE_CONTROL_SHAPE =
    /^\s*[a-z-]+(?:=\d+)?(?:\s*,\s*[a-z-]+(?:=\d+)?)+\s*$|^\s*s-maxage=\d+\s*$|^\s*max-age=\d+\s*$/i

/** `Cache-Control`-shaped (comma-separated directives) and public or positive max-age. */
export const isPublicCacheString = (s) => {
    if (!CACHE_CONTROL_SHAPE.test(s)) return false
    if (/\b(?:private|no-store)\b/i.test(s)) return false
    return (
        /\bpublic\b/i.test(s) ||
        /\bs-maxage=[1-9]/i.test(s) ||
        /(?:^|[\s,])max-age=[1-9]/i.test(s)
    )
}

const propName = (p) =>
    p.key?.type === 'Identifier' ? p.key.name : p.key?.value

export const isPublicPolicyObject = (obj) => {
    let isPrivate = false
    let isPublic = false
    for (const p of obj.properties) {
        if (p.type !== 'Property') continue
        const key = propName(p)
        const value = unwrap(p.value)
        const lit = value?.type === 'Literal' ? value.value : undefined
        if (
            (key === 'private' && lit === true) ||
            (key === 'scope' && lit === 'private')
        )
            isPrivate = true
        if (key === '_tag' && lit === 'Private') isPrivate = true
        if (
            (key === 'public' && lit === true) ||
            (key === 'scope' && lit === 'public')
        )
            isPublic = true
        // The kit's `ReadCachePolicy` (`@alecsibilia/ui-kit/server`): `{ _tag: "Shared", maxAgeSec, ... }`.
        if (key === '_tag' && lit === 'Shared') isPublic = true
        if (PUBLIC_NUMBER_KEYS.has(key) && typeof lit === 'number' && lit > 0)
            isPublic = true
    }
    return isPublic && !isPrivate
}

// --- Session use in other files (text heuristic) ---------------------------

const fileCache = new Map()

/** Relative imports of `text`: local name -> { source, name }. */
const importsInText = (text) => {
    const out = new Map()
    for (const m of text.matchAll(
        /^import\s+(?!type\b)\{([^}]*)\}\s*from\s*["'](\.[^"']+)["']/gm
    )) {
        for (const part of m[1].split(',')) {
            const spec = part.trim().replace(/^type\s+/, '')
            if (!spec || part.trim().startsWith('type ')) continue
            const [name, local] = spec.split(/\s+as\s+/)
            out.set((local ?? name).trim(), { source: m[2], name: name.trim() })
        }
    }
    return out
}

/**
 * Top-level names in the file at `path` whose declaration mentions
 * `Session`, a name imported from a relative file that does (followed up
 * to `depth` files deep), or another such top-level name (transitively).
 */
export const sessionNamesInFile = (path, depth = 3, visiting = new Set()) => {
    const mtime = statSync(path).mtimeMs
    const cached = fileCache.get(path)
    if (cached && cached.mtime === mtime) return cached.names
    if (visiting.has(path) || depth < 0) return new Set()
    visiting.add(path)
    const text = readFileSync(path, 'utf8')
    const chunks = new Map()
    let current
    for (const line of text.split('\n')) {
        const m =
            /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/.exec(
                line
            )
        if (m) {
            current = m[1]
            chunks.set(current, '')
        } else if (
            /^(?:import|export\s*\{|export\s+type|type|interface)\b/.test(line)
        ) {
            current = undefined
        }
        if (current) chunks.set(current, chunks.get(current) + line + '\n')
    }
    const tainted = new Set(['Session'])
    for (const [local, imp] of importsInText(text)) {
        const target = resolveRelative(path, imp.source)
        if (
            target &&
            sessionNamesInFile(target, depth - 1, visiting).has(imp.name)
        )
            tainted.add(local)
    }
    const uses = new Set()
    let changed = true
    while (changed) {
        changed = false
        for (const [name, body] of chunks) {
            if (uses.has(name)) continue
            for (const t of [...tainted, ...uses]) {
                if (
                    new RegExp(
                        `(?<![\\w$])${t.replace(/\$/g, '\\$')}(?![\\w$])`
                    ).test(body)
                ) {
                    uses.add(name)
                    changed = true
                    break
                }
            }
        }
    }
    visiting.delete(path)
    fileCache.set(path, { mtime, names: uses })
    return uses
}

export const resolveRelative = (from, source) => {
    const base = resolve(dirname(from), source)
    for (const ext of EXTENSIONS) {
        const candidate = base + ext
        if (existsSync(candidate) && statSync(candidate).isFile())
            return candidate
    }
    return undefined
}

// --- AST helpers ------------------------------------------------------------

/** Identifier names read in `node` (not member properties, keys, or types). */
export const readNames = (node) => {
    const out = new Set()
    const walk = (n, parent, key) => {
        if (!n || typeof n.type !== 'string') return
        if (
            n.type.startsWith('TS') &&
            n.type !== 'TSAsExpression' &&
            n.type !== 'TSSatisfiesExpression' &&
            n.type !== 'TSNonNullExpression'
        )
            return
        if (n.type === 'Identifier') {
            const isProp =
                parent?.type === 'MemberExpression' &&
                key === 'property' &&
                !parent.computed
            const isKey =
                parent?.type === 'Property' && key === 'key' && !parent.computed
            if (!isProp && !isKey) out.add(n.name)
            return
        }
        for (const k of Object.keys(n)) {
            if (
                k === 'parent' ||
                k === 'loc' ||
                k === 'range' ||
                k === 'typeAnnotation' ||
                k === 'returnType' ||
                k === 'typeArguments' ||
                k === 'typeParameters'
            )
                continue
            const v = n[k]
            if (Array.isArray(v)) v.forEach((item) => walk(item, n, k))
            else if (v && typeof v.type === 'string') walk(v, n, k)
        }
    }
    walk(node)
    return out
}

/** Names declared by a top-level statement. */
export const declaredNames = (statement) => {
    const target =
        statement.type === 'ExportNamedDeclaration' ||
        statement.type === 'ExportDefaultDeclaration'
            ? statement.declaration
            : statement
    if (!target) return []
    if (target.type === 'VariableDeclaration') {
        return target.declarations.flatMap((d) =>
            d.id.type === 'Identifier' ? [d.id.name] : []
        )
    }
    if (
        (target.type === 'FunctionDeclaration' ||
            target.type === 'ClassDeclaration') &&
        target.id
    )
        return [target.id.name]
    return []
}
