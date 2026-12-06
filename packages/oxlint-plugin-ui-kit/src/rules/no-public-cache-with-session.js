import { calleeName, moduleSource, unwrap } from '../ast.js'
import {
    DEFAULT_HELPERS,
    DEFAULT_RUNNERS,
    declaredNames,
    isPublicCacheString,
    isPublicPolicyObject,
    isPublicPolicyText,
    readNames,
    resolveRelative,
    sessionNamesInFile,
    tableEntryText,
} from '../cache-policy.js'

/**
 * HEURISTIC. A read that depends on the session is never shared-cached
 * (framework rules, "Owner decisions": public, non-personal GET reads may
 * be edge-cached with an explicit policy; anything that depends on the
 * session is never shared-cached; no session data in shared caches).
 *
 * The rule finds each public cache policy in a server or registry file and
 * the read it belongs to, and reports the policy when that read uses the
 * `Session` service.
 *
 * A public cache policy is:
 * - a call to a public policy helper (option `publicHelpers`, default
 *   `publicCache`, `edgeCache`, `sharedCache`, `cachePublic`) with no
 *   `0` first argument;
 * - a `Cache-Control`-shaped string literal with `public`, `s-maxage=N>0`
 *   or `max-age=N>0` (and no `private` / `no-store`);
 * - a policy object: the kit's `ReadCachePolicy` `{ _tag: "Shared", ... }`
 *   (`@alecsibilia/ui-kit/server`, applied by the app's `runRead`), `{ scope:
 *   "public" }`, `{ public: true }`, or a positive `maxAgeSec` / `sMaxAge`
 *   / `sMaxage` / `edgeTtl` / `sharedMaxAge` / `maxAge` with no
 *   `_tag: "Private"` / `private: true` / `scope: "private"` beside it.
 *
 * The kit also forces `private, no-store` at runtime when a read touched
 * the session (`readCacheHeaders({ ..., read: { sessionRead } })`); this rule makes
 * the contradiction visible where the policy is declared.
 *
 * The read it belongs to is the nearest enclosing: entry of a
 * `createQueryRegistry({ id, queries })` `queries` object, `GET(...)` / `query(...)` call, or
 * top-level statement. That read uses `Session` when the identifier
 * `Session` is referenced in it, in a same-file top-level declaration it
 * references (transitively), or in the declaration of a name it imports
 * from a relative file (read from disk: the same check on its text,
 * following its own relative imports up to three files deep).
 *
 * A read runner call (option `readRunners`, default `runRead`) whose
 * `policy` (or any argument) is a table entry
 * (`runRead({ policy: READ_CACHE.loadPlan, program })`) is
 * checked too: the entry is looked up by key in the table's source (this
 * file, or a relative import), and is public when it is a public helper
 * call (`shared(60, 300, ...)`) or a `{ _tag: "Shared" }` object.
 *
 * A policy declared as its own top-level const belongs to every top-level
 * statement that references it.
 *
 * Limits: the session reached through a package import, a re-export
 * chain, or a Layer that provides `Session` implicitly is not seen; a
 * policy built at runtime (`"public, max-age=" + n`) with a non-literal
 * `n` is not seen; type-only mentions of `Session` in a declaration's text
 * count in imported files.
 */

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '(Heuristic) A read that uses the `Session` service may not set a public / shared cache policy (`public`, `s-maxage`, `max-age>0`).',
        },
        messages: {
            sessionCached:
                "This read uses the `Session` service ({{via}}) but sets a public cache policy. Session-dependent reads are never shared-cached: declare it `Private` (`{ _tag: 'Private' }`, `Cache-Control: private, no-store`).",
        },
        schema: [
            {
                type: 'object',
                properties: {
                    publicHelpers: { type: 'array', items: { type: 'string' } },
                    readRunners: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const filename = context.physicalFilename ?? context.filename ?? ''
        const helpers = new Set(
            context.options?.[0]?.publicHelpers ?? DEFAULT_HELPERS
        )
        const runners = new Set(
            context.options?.[0]?.readRunners ?? DEFAULT_RUNNERS
        )
        const policies = []
        const runnerCalls = []
        // An entry of `createQueryRegistry({ id, queries: { ... } })`.
        const isRegistryEntry = (node) => {
            if (
                node.type !== 'Property' ||
                node.parent?.type !== 'ObjectExpression'
            )
                return false
            const queries = node.parent.parent
            if (
                queries?.type !== 'Property' ||
                (queries.key?.name ?? queries.key?.value) !== 'queries'
            )
                return false
            const call = queries.parent?.parent
            return (
                call?.type === 'CallExpression' &&
                calleeName(call.callee) === 'createQueryRegistry'
            )
        }
        // A runner's arguments: the values of its one object argument
        // (`runRead({ policy, program })`), else its positional arguments.
        const argsOf = (call) => {
            const first = unwrap(call.arguments[0])
            if (
                call.arguments.length === 1 &&
                first?.type === 'ObjectExpression'
            )
                return first.properties
                    .filter((p) => p.type === 'Property')
                    .map((p) => p.value)
            return call.arguments
        }
        const isReadCall = (node) =>
            node.type === 'CallExpression' &&
            ['GET', 'query'].includes(calleeName(node.callee))

        return {
            CallExpression: (node) => {
                const name = calleeName(node.callee)
                if (name && runners.has(name)) runnerCalls.push(node)
                if (!name || !helpers.has(name)) return
                const first = unwrap(node.arguments[0])
                if (first?.type === 'Literal' && first.value === 0) return
                policies.push(node)
            },
            Literal: (node) => {
                if (
                    typeof node.value === 'string' &&
                    isPublicCacheString(node.value)
                )
                    policies.push(node)
            },
            ObjectExpression: (node) => {
                if (isPublicPolicyObject(node)) policies.push(node)
            },
            'Program:exit': (program) => {
                if (policies.length === 0 && runnerCalls.length === 0) return
                // Top-level declarations and relative imports of this file.
                const topLevel = new Map()
                const imported = new Map() // local name -> { path, name }
                for (const statement of program.body) {
                    for (const n of declaredNames(statement))
                        topLevel.set(n, statement)
                    if (
                        statement.type !== 'ImportDeclaration' ||
                        statement.importKind === 'type'
                    )
                        continue
                    const source = moduleSource(statement)
                    if (typeof source !== 'string' || !source.startsWith('.'))
                        continue
                    const path = resolveRelative(filename, source)
                    if (!path) continue
                    for (const s of statement.specifiers ?? []) {
                        if (
                            s.type !== 'ImportSpecifier' ||
                            s.importKind === 'type'
                        )
                            continue
                        imported.set(s.local.name, {
                            path,
                            name: s.imported?.name ?? s.imported?.value,
                        })
                    }
                }
                const memo = new Map()
                /** Why `node` uses Session (a short trail), or undefined. */
                const sessionVia = (node, seen = new Set()) => {
                    for (const name of readNames(node)) {
                        if (name === 'Session') return '`Session`'
                        if (seen.has(name)) continue
                        seen.add(name)
                        if (memo.has(name)) {
                            if (memo.get(name)) return memo.get(name)
                            continue
                        }
                        let via
                        const local = topLevel.get(name)
                        if (local && local !== node) {
                            const inner = sessionVia(local, seen)
                            if (inner) via = `\`${name}\` -> ${inner}`
                        }
                        const imp = imported.get(name)
                        if (
                            !via &&
                            imp &&
                            sessionNamesInFile(imp.path).has(imp.name)
                        )
                            via = `\`${name}\` -> \`Session\``
                        memo.set(name, via)
                        if (via) return via
                    }
                    return undefined
                }
                const policySet = new Set(policies)
                const reported = new Set()
                for (const policy of policies) {
                    // One report per policy: an object inside a helper call is the same policy.
                    let nested = false
                    for (let a = policy.parent; a; a = a.parent)
                        if (policySet.has(a)) nested = true
                    if (nested) continue
                    let read = policy
                    for (let a = policy.parent; a; a = a.parent) {
                        read = a
                        if (
                            isRegistryEntry(a) ||
                            isReadCall(a) ||
                            a.parent?.type === 'Program'
                        )
                            break
                    }
                    let via = sessionVia(read)
                    // A policy declared on its own (`const policy = { _tag: "Shared", ... }`)
                    // belongs to the reads that use it.
                    if (!via && read.parent?.type === 'Program') {
                        const names = new Set(declaredNames(read))
                        for (const other of program.body) {
                            if (other === read || names.size === 0) continue
                            const reads = readNames(other)
                            if (![...names].some((n) => reads.has(n))) continue
                            const inner = sessionVia(other)
                            if (inner) {
                                via = `used by \`${declaredNames(other)[0] ?? 'a read'}\`, ${inner}`
                                break
                            }
                        }
                    }
                    if (!via) continue
                    const key = `${policy.start ?? policy.range?.[0]}`
                    if (reported.has(key)) continue
                    reported.add(key)
                    context.report({
                        node: policy,
                        messageId: 'sessionCached',
                        data: { via },
                    })
                }
                // `runRead({ policy: TABLE.key, program })`: the policy lives in a table (this
                // file or a relative import); look its entry up by key.
                const sourceText = context.sourceCode?.getText?.() ?? ''
                const entryText = (object, key) => {
                    const local = topLevel.get(object)
                    if (local) {
                        const re = new RegExp(
                            `(?:^|[\\s{,])${key}\\s*:\\s*([^\\n]*)`
                        )
                        const declText = sourceText.slice(
                            local.start ?? local.range?.[0],
                            local.end ?? local.range?.[1]
                        )
                        return re.exec(declText)?.[1]
                    }
                    const imp = imported.get(object)
                    return imp ? tableEntryText(imp.path, key) : undefined
                }
                for (const call of runnerCalls) {
                    const args = argsOf(call)
                    const publicArg = args.find((arg) => {
                        const a = unwrap(arg)
                        if (policySet.has(a)) return false // inline: reported above
                        if (
                            a?.type !== 'MemberExpression' ||
                            a.computed ||
                            a.property.type !== 'Identifier'
                        )
                            return false
                        const object = unwrap(a.object)
                        if (object?.type !== 'Identifier') return false
                        const text = entryText(object.name, a.property.name)
                        return (
                            text !== undefined &&
                            isPublicPolicyText(text, helpers)
                        )
                    })
                    if (!publicArg) continue
                    const program = args.filter((arg) => arg !== publicArg)
                    let via
                    for (const arg of program) {
                        via = sessionVia(arg)
                        if (via) break
                    }
                    if (via)
                        context.report({
                            node: publicArg,
                            messageId: 'sessionCached',
                            data: { via },
                        })
                }
            },
        }
    },
}
