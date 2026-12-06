import {
    collectViewBindings,
    isFunction,
    isSendCallee,
    jsxAttributeName,
    jsxTagName,
    JSX_TYPES,
    unwrap,
} from '../ast.js'

/**
 * Island props are JSON (framework-rules.md, "Server and SSR"; kit `Json<T>`):
 * the server serializes them into the page and the island chunk reads them
 * back, so functions, class instances and JSX do not survive. The type
 * check (`Json<P>`) is bypassed by `any` / casts; this rule checks the
 * `<Island props={...}>` expression itself:
 *
 * - no function expressions (`() => ...`, `function`), at any depth;
 * - no identifier bound to a function in this file (a local `function`,
 *   `const f = () => ...`), to a model's `send`, or to a model's state
 *   accessor itself (`state` instead of `state()`);
 * - no `new X(...)` (Dates, Maps, class instances), regex or BigInt
 *   literals, `undefined`, or JSX;
 * - `send={...}` is the host model's `send` binding (or `props.send*`),
 *   never a callback: the island talks back only with Messages.
 *
 * Allowed: literals, template literals, identifiers (imported data, model
 * selectors' results), member reads, calls (selectors; their arguments are
 * not checked), arrays and objects of those, spreads.
 */
const ALLOWED_LEAVES = new Set([
    'Literal',
    'TemplateLiteral',
    'MemberExpression',
    'CallExpression',
    'Identifier',
])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                "`<Island props>` is JSON (no functions, instances, JSX or `undefined`) and `<Island send>` is the host model's `send`.",
        },
        messages: {
            notJson:
                "Island props are JSON: {{what}} does not survive serialization into the page. Pass data (a model selector's result), and talk back with Messages through `send`.",
            send: "`<Island send>` takes the host model's `send` (from `createModel` / `usePageModel`, or `props.send*`), not a callback.",
        },
        schema: [],
    },
    create(context) {
        let bindings = { stateNames: new Set(), sendNames: new Set() }
        const report = (node, what) =>
            context.report({ node, messageId: 'notJson', data: { what } })

        const resolve = (identifier) => {
            const sourceCode = context.sourceCode
            if (typeof sourceCode?.getScope !== 'function') return undefined
            let scope = sourceCode.getScope(identifier)
            while (scope) {
                const variable = scope.set?.get(identifier.name)
                if (variable) return variable
                scope = scope.upper
            }
            return undefined
        }
        const isLocalFunction = (identifier) => {
            const variable = resolve(identifier)
            return (variable?.defs ?? []).some(
                (d) =>
                    d.type === 'FunctionName' ||
                    (d.type === 'Variable' &&
                        d.node?.id?.type === 'Identifier' &&
                        isFunction(unwrap(d.node.init)))
            )
        }

        const check = (raw) => {
            const node = unwrap(raw)
            if (!node) return
            if (isFunction(node) || node.type === 'ClassExpression')
                return report(node, 'a function')
            if (node.type === 'NewExpression')
                return report(node, '`new` (a class instance)')
            if (JSX_TYPES.has(node.type)) return report(node, 'JSX')
            if (node.type === 'Literal') {
                if (node.regex) return report(node, 'a regex')
                if (node.bigint !== undefined && node.bigint !== null)
                    return report(node, 'a BigInt')
                return
            }
            if (node.type === 'Identifier') {
                if (node.name === 'undefined')
                    return report(node, '`undefined`')
                if (bindings.sendNames.has(node.name))
                    return report(
                        node,
                        `\`${node.name}\` (a send function; pass it as \`send\`)`
                    )
                if (bindings.stateNames.has(node.name))
                    return report(
                        node,
                        `\`${node.name}\` (an accessor; read it: \`${node.name}()\`)`
                    )
                if (isLocalFunction(node))
                    return report(node, `\`${node.name}\` (a function)`)
                return
            }
            if (
                node.type === 'MemberExpression' &&
                isSendCallee(node, bindings.sendNames)
            ) {
                return report(node, 'a send function')
            }
            if (node.type === 'ArrayExpression') {
                for (const el of node.elements)
                    check(el?.type === 'SpreadElement' ? el.argument : el)
                return
            }
            if (node.type === 'ObjectExpression') {
                for (const p of node.properties) {
                    if (p.type === 'SpreadElement') check(p.argument)
                    else if (p.method || p.kind === 'get' || p.kind === 'set')
                        report(p, 'a method')
                    else check(p.value)
                }
                return
            }
            if (ALLOWED_LEAVES.has(node.type)) return
            // Anything else (conditionals, operators) is a decision, reported by
            // the JSX logic rules; data-wise it is fine when its parts are.
            if (node.type === 'ConditionalExpression')
                return (check(node.consequent), check(node.alternate))
            if (node.type === 'LogicalExpression')
                return (check(node.left), check(node.right))
        }

        return {
            Program: (program) => {
                bindings = collectViewBindings(program)
            },
            JSXAttribute: (node) => {
                if (jsxTagName(node.parent) !== 'Island') return
                const name = jsxAttributeName(node)
                const value = node.value
                if (
                    value?.type !== 'JSXExpressionContainer' ||
                    value.expression.type === 'JSXEmptyExpression'
                )
                    return
                if (name === 'props') check(value.expression)
                if (
                    name === 'send' &&
                    !isSendCallee(value.expression, bindings.sendNames)
                ) {
                    context.report({ node, messageId: 'send' })
                }
            },
        }
    },
}
