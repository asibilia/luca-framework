import {
    forEachChild,
    hasDirective,
    isFunction,
    memberPropertyName,
    unwrap,
} from '../ast.js'

/**
 * HEURISTIC. Every `"use server"` export is a public endpoint and must decode
 * its raw input with Effect Schema before doing anything else with it.
 *
 * Which functions are endpoints: decided by the `"use server"` directive, not
 * by the file's path. A file whose prologue is `"use server"` makes every
 * exported function an endpoint; a function whose own body starts with
 * `"use server"` is one too. Enable the rule on every app file.
 *
 * What counts as decoding: the first statement that mentions a parameter must
 * pass that parameter straight into either
 * - a decoder: any call whose callee (or curried callee, as in
 *   `Schema.decodeUnknownSync(S)(raw)` / `decodeInput({ schema: S, what: "x" })(raw)`) is named
 *   `decode*`, or is listed in `options.decoders`; or
 * - a delegate: a call whose callee name matches one of `options.delegates`
 *   (regexes, default `["Program$"]`), e.g. `getPlanProgram(raw)`.
 *
 * Delegates are checked too, where they are defined: any exported function
 * whose name matches a delegate pattern (in any file the rule runs on) must
 * itself decode its parameter first, looking through wrappers such as
 * `Effect.gen(function* () { ... })`. So "the export calls `*Program`, the
 * program decodes" is enforced on both sides, by naming convention. Limit:
 * the rule cannot follow an import across files, so it trusts that the
 * `*Program` an endpoint calls is one the rule also linted.
 *
 * Statements before the first one that mentions a parameter are fine; a
 * statement that uses the raw input before decoding it (even logging it) is
 * reported.
 */
const DEFAULT_DELEGATES = ['Program$']

/** Name at the head of a (possibly curried) call: `f` in `f(a)(b)`, `decode` in `S.decode(x)(y)`. */
const headCalleeName = (callee) => {
    let target = unwrap(callee)
    while (target?.type === 'CallExpression') target = unwrap(target.callee)
    if (target?.type === 'Identifier') return target.name
    return memberPropertyName(target)
}

/** Walks `node` without entering nested functions; returns the nested functions met. */
const walkShallow = (node, visit) => {
    const nested = []
    const walk = (n) => {
        if (n !== node && isFunction(n)) {
            nested.push(n)
            return
        }
        visit(n)
        forEachChild(n, walk)
    }
    walk(node)
    return nested
}

const mentions = (node, names) => {
    let found = false
    const walk = (n) => {
        if (found) return
        if (n.type === 'Identifier' && names.has(n.name)) {
            found = true
            return
        }
        // `a.raw` and `{ raw: 1 }` name a property, not the parameter.
        if (n.type === 'MemberExpression' && !n.computed) return walk(n.object)
        if (n.type === 'Property' && !n.computed) return walk(n.value)
        forEachChild(n, walk)
    }
    walk(node)
    return found
}

const paramNames = (fn) => {
    const names = new Set()
    for (const p of fn.params) {
        const target = p.type === 'AssignmentPattern' ? p.left : p
        if (target.type === 'Identifier') names.add(target.name)
    }
    return names
}

const bodyStatements = (fn) =>
    fn.body.type === 'BlockStatement'
        ? fn.body.body.filter(
              (s) =>
                  !(
                      s.type === 'ExpressionStatement' &&
                      typeof s.directive === 'string'
                  )
          )
        : [fn.body]

/**
 * Does `fn` decode one of `names` in the first statement that mentions them?
 * Descends into the first nested function of that statement (an
 * `Effect.gen` / `Effect.fn` body) when the statement itself has no decode.
 */
const decodesFirst = (fn, names, isDecodeCall, depth = 0) => {
    const first = bodyStatements(fn).find((s) => mentions(s, names))
    if (!first) return true // never reads its input
    let found = false
    const nested = walkShallow(first, (n) => {
        if (found || n.type !== 'CallExpression' || !isDecodeCall(n)) return
        if (
            n.arguments.some(
                (a) =>
                    unwrap(a)?.type === 'Identifier' &&
                    names.has(unwrap(a).name)
            )
        )
            found = true
    })
    if (found) return true
    const inner = nested.find((f) => mentions(f.body, names))
    return (
        inner !== undefined &&
        depth < 3 &&
        decodesFirst(inner, names, isDecodeCall, depth + 1)
    )
}

/** `[name, fn]` for every exported function (declaration, const arrow, default). */
const exportedFunctions = (program) => {
    const out = []
    for (const statement of program.body) {
        if (
            statement.type === 'ExportDefaultDeclaration' &&
            isFunction(statement.declaration)
        ) {
            out.push(['default', statement.declaration])
        }
        if (
            statement.type !== 'ExportNamedDeclaration' ||
            !statement.declaration
        )
            continue
        const declaration = statement.declaration
        if (declaration.type === 'FunctionDeclaration')
            out.push([declaration.id.name, declaration])
        if (declaration.type === 'VariableDeclaration') {
            for (const d of declaration.declarations) {
                const init = unwrap(d.init)
                if (isFunction(init) && d.id.type === 'Identifier')
                    out.push([d.id.name, init])
            }
        }
    }
    return out
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '(Heuristic) `"use server"` exports decode their input with Effect Schema before using it, directly or through a `*Program` delegate that does.',
        },
        messages: {
            undecoded:
                '`"use server"` export `{{name}}` is a public endpoint but does not decode its input before using it. Pass the raw argument straight to a `decode*` call or a `*Program` delegate that decodes first; map failures to `ValidationFailed`.',
            delegateUndecoded:
                '`{{name}}` is a decode delegate for `"use server"` exports (its name matches `{{pattern}}`), so its first use of the input must decode it with Effect Schema.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    decoders: { type: 'array', items: { type: 'string' } },
                    delegates: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const options = context.options?.[0] ?? {}
        const decoders = new Set(options.decoders ?? [])
        const delegatePatterns = (options.delegates ?? DEFAULT_DELEGATES).map(
            (p) => new RegExp(p)
        )
        const isDecoder = (name) =>
            name !== undefined && (/^decode/.test(name) || decoders.has(name))
        const delegateMatch = (name) =>
            name === undefined
                ? undefined
                : delegatePatterns.find((re) => re.test(name))
        const endpointDecodes = (call) => {
            const name = headCalleeName(call.callee)
            return isDecoder(name) || delegateMatch(name) !== undefined
        }
        const delegateDecodes = (call) => isDecoder(headCalleeName(call.callee))

        const report = (fn, name, messageId, data = {}) =>
            context.report({
                node: fn.id ?? fn,
                messageId,
                data: { name, ...data },
            })

        return {
            Program: (program) => {
                const seen = new Set()
                const checkEndpoint = (name, fn) => {
                    seen.add(fn)
                    const names = paramNames(fn)
                    if (fn.params.length > 0 && names.size === 0)
                        return report(fn, name, 'undecoded') // destructured raw input
                    if (!decodesFirst(fn, names, endpointDecodes))
                        report(fn, name, 'undecoded')
                }

                const exported = exportedFunctions(program)
                if (hasDirective(program.body, 'use server')) {
                    for (const [name, fn] of exported) checkEndpoint(name, fn)
                }
                const walk = (n) => {
                    if (
                        isFunction(n) &&
                        !seen.has(n) &&
                        n.body?.type === 'BlockStatement' &&
                        hasDirective(n.body.body, 'use server')
                    ) {
                        const name =
                            n.id?.name ??
                            (n.parent?.type === 'VariableDeclarator'
                                ? n.parent.id.name
                                : 'default')
                        checkEndpoint(name, n)
                    }
                    forEachChild(n, walk)
                }
                walk(program)

                for (const [name, fn] of exported) {
                    const pattern = delegateMatch(name)
                    if (
                        pattern === undefined ||
                        seen.has(fn) ||
                        fn.params.length === 0
                    )
                        continue
                    if (!decodesFirst(fn, paramNames(fn), delegateDecodes)) {
                        report(fn, name, 'delegateUndecoded', {
                            pattern: pattern.source,
                        })
                    }
                }
            },
        }
    },
}
