import { staticMemberPath, unwrap } from '../ast.js'

/**
 * `update` and selectors are pure: no clock, randomness, timers, network or
 * DOM in `.model.ts`. Time and ids arrive in Messages; effects are Commands.
 * (After @foldkit/oxlint-plugin's `no-impure-call-at-decision-time`.)
 *
 * Aliases count: `const at = Date.now`, `const { now } = Date`,
 * `const D = Date`, `const get = fetch`, `globalThis.X` are reported where
 * the impure value escapes, so calling it later under another name is
 * covered. `Date` / `Math` stay usable for their pure members
 * (`Date.UTC`, `Math.max`, `new Date(ms)`, `const { UTC } = Date`).
 */
const IMPURE_CALLS = new Set([
    'Date.now',
    'Math.random',
    'performance.now',
    'crypto.randomUUID',
    'crypto.getRandomValues',
])
const IMPURE_FUNCTIONS = new Set([
    'fetch',
    'setTimeout',
    'setInterval',
    'queueMicrotask',
    'requestAnimationFrame',
])
const DOM_GLOBALS = new Set([
    'window',
    'document',
    'localStorage',
    'sessionStorage',
    'navigator',
    'location',
])

const isUnshadowedGlobal = (context, node, name) => {
    const sourceCode = context.sourceCode
    if (typeof sourceCode?.getScope !== 'function') return true
    let scope = sourceCode.getScope(node)
    while (scope) {
        const variable = scope.set?.get(name)
        if (variable)
            return scope.type === 'global' && variable.defs.length === 0
        scope = scope.upper
    }
    return true
}

/** Namespace globals whose impure members are listed above. */
const IMPURE_NAMESPACES = new Map()
for (const path of IMPURE_CALLS) {
    const [ns, member] = path.split('.')
    if (!IMPURE_NAMESPACES.has(ns)) IMPURE_NAMESPACES.set(ns, new Set())
    IMPURE_NAMESPACES.get(ns).add(member)
}
/** Ways to reach any global without naming it. */
const GLOBAL_OBJECTS = new Set(['globalThis', 'self', 'global'])

const isPropertyKey = (node) => {
    const parent = node.parent
    if (!parent) return false
    if (
        parent.type === 'MemberExpression' &&
        parent.property === node &&
        !parent.computed
    )
        return true
    if (
        (parent.type === 'Property' ||
            parent.type === 'PropertyDefinition' ||
            parent.type === 'MethodDefinition') &&
        parent.key === node &&
        !parent.computed
    ) {
        return parent.type !== 'Property' || !parent.shorthand
    }
    return false
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No clock, randomness, timers, fetch or DOM globals in `.model.ts` (called, aliased or destructured); pass them in Messages or run them as Commands.',
        },
        messages: {
            impure: '`{{what}}` is impure and makes `update` / selectors untestable. Put the value in a Message, or run it as a Command.',
        },
        schema: [],
    },
    create(context) {
        const report = (node, what) =>
            context.report({ node, messageId: 'impure', data: { what } })
        const global = (node, name) => isUnshadowedGlobal(context, node, name)
        return {
            // `Date.now()`, `const at = Date.now`, `Date["now"]`.
            MemberExpression: (node) => {
                const object = unwrap(node.object)
                if (object?.type !== 'Identifier') return
                const path = staticMemberPath(node)
                if (
                    path !== undefined &&
                    IMPURE_CALLS.has(path) &&
                    global(node, object.name)
                ) {
                    const called =
                        node.parent?.type === 'CallExpression' &&
                        unwrap(node.parent.callee) === node
                    return report(node, called ? `${path}()` : path)
                }
                if (DOM_GLOBALS.has(object.name) && global(node, object.name))
                    return report(node, object.name)
                if (
                    GLOBAL_OBJECTS.has(object.name) &&
                    global(node, object.name)
                )
                    report(node, object.name)
            },
            Identifier: (node) => {
                if (isPropertyKey(node)) return
                const parent = node.parent
                // `fetch(...)`, `const f = fetch`, `setTimeout`.
                if (
                    IMPURE_FUNCTIONS.has(node.name) &&
                    global(node, node.name)
                ) {
                    const called =
                        parent?.type === 'CallExpression' &&
                        unwrap(parent.callee) === node
                    return report(node, called ? `${node.name}()` : node.name)
                }
                // `const D = Date; D.now()`, `const { now } = Date`, `f(Math)`: the
                // namespace escapes, so its impure members can be reached unnamed.
                if (
                    IMPURE_NAMESPACES.has(node.name) &&
                    global(node, node.name)
                ) {
                    if (
                        parent?.type === 'MemberExpression' &&
                        parent.object === node
                    )
                        return
                    if (
                        parent?.type === 'NewExpression' &&
                        parent.callee === node
                    )
                        return
                    if (
                        parent?.type === 'TSTypeQuery' ||
                        parent?.type === 'TSQualifiedName' ||
                        parent?.type === 'TSTypeReference'
                    )
                        return
                    if (
                        parent?.type === 'VariableDeclarator' &&
                        parent.init === node &&
                        parent.id.type === 'ObjectPattern'
                    ) {
                        const impure = IMPURE_NAMESPACES.get(node.name)
                        const hit = parent.id.properties.find(
                            (p) =>
                                p.type === 'Property' &&
                                !p.computed &&
                                p.key.type === 'Identifier' &&
                                impure.has(p.key.name)
                        )
                        if (hit)
                            return report(hit, `${node.name}.${hit.key.name}`)
                        if (
                            !parent.id.properties.some(
                                (p) => p.type === 'RestElement'
                            )
                        )
                            return
                    }
                    report(node, node.name)
                }
            },
            NewExpression: (node) => {
                const callee = unwrap(node.callee)
                if (
                    callee?.type === 'Identifier' &&
                    callee.name === 'Date' &&
                    node.arguments.length === 0 &&
                    global(node, 'Date')
                ) {
                    report(node, 'new Date()')
                }
            },
        }
    },
}
