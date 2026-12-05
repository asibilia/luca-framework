import { collectViewBindings, isSendCallee, unwrap } from '../ast.js'

/**
 * HEURISTIC. Every action is a Message. An event-handler prop (`on[A-Z]*`)
 * in a view must be either
 * - a single-expression arrow whose body is a send call:
 *   `onClick={() => send({ _tag: "Saved" })}`,
 *   `onInput={(v) => props.send({ _tag: "Typed", v })}`; or
 * - a function imported from a `.model.ts` file.
 * Raw callbacks (`onClick={() => props.onFix()}`, `onClick={handler}`,
 * `onClick={() => { ... }}`) are reported: pass `send` down instead.
 * Limit: send bindings are recognised by origin (`createModel`) or by the
 * `props.send*` name, not by type.
 */
export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '(Heuristic) Event-handler props are `() => send*(Message)` or a `.model.ts` function; no raw callbacks.',
        },
        messages: {
            handler:
                '`{{name}}` must send a Message: `() => send({ _tag: "..." })` (or `props.send`), or a function imported from a `.model.ts` file. Pass `send` to child views instead of callbacks.',
        },
        schema: [],
    },
    create(context) {
        let bindings = {
            modelImports: new Set(),
            stateNames: new Set(),
            sendNames: new Set(),
        }
        const ok = (expression) => {
            const value = unwrap(expression)
            if (value?.type === 'Identifier')
                return bindings.modelImports.has(value.name)
            if (
                value?.type !== 'ArrowFunctionExpression' ||
                value.body.type === 'BlockStatement'
            )
                return false
            const body = unwrap(value.body)
            return (
                body?.type === 'CallExpression' &&
                isSendCallee(body.callee, bindings.sendNames)
            )
        }
        return {
            Program: (program) => {
                bindings = collectViewBindings(program)
            },
            JSXAttribute: (node) => {
                const name =
                    node.name?.type === 'JSXIdentifier'
                        ? node.name.name
                        : undefined
                if (name === undefined || !/^on[A-Z]/.test(name)) return
                const value = node.value
                if (
                    value?.type !== 'JSXExpressionContainer' ||
                    value.expression.type === 'JSXEmptyExpression'
                )
                    return
                if (!ok(value.expression))
                    context.report({
                        node,
                        messageId: 'handler',
                        data: { name },
                    })
            },
        }
    },
}
