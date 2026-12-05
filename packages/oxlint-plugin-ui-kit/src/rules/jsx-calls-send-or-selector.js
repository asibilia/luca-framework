import {
    collectViewBindings,
    forEachChild,
    isFunction,
    isInsideJsxContainer,
    isSendCallee,
    rootIdentifierName,
    unwrap,
} from '../ast.js'

/**
 * HEURISTIC. Calls in JSX are limited to sending Messages and to selectors
 * imported from `.model.ts` files. Inside `attr={...}` / `{...}` children
 * (and callbacks nested there) a call is allowed only when its callee is:
 * - a send function: a `send*` binding from `const [state, send] =
 *   createModel(...)`, or `props.send*` (send handed to a child view);
 * - a value imported from a `.model.ts` file (or a member of one);
 * - the model's state accessor with no arguments (`state()`), or a
 *   `createServerValue(...)` accessor (`renderedAt()`);
 * - a no-argument accessor on a parameter of a render callback written in
 *   the JSX (`<For>{(item) => item().id}`, `ok={(data, meta) => meta.isPending()}`):
 *   these are the kit's own reactive reads;
 * - a local derived accessor `const x = () => <expression>` (no parameters,
 *   no block body) called with no arguments, when every call inside its
 *   expression is itself allowed: `const badge = () => statusBadge(state())`
 *   is a selector read with a name.
 *
 * Limits: bindings are collected per file, not per component; the rule does
 * not know types, so a no-argument method on a render parameter
 * (`row.toString()`) passes; a selector re-exported through a non-model file
 * is reported (import it from the `.model.ts` file).
 */
const renderParamOwner = (node, name) => {
    for (let a = node.parent; a; a = a.parent) {
        if (!isFunction(a)) continue
        const owns = a.params.some(
            (p) => p.type === 'Identifier' && p.name === name
        )
        if (owns) return a
    }
    return undefined
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                "(Heuristic) Calls in JSX only to `send*(...)`, `.model.ts` selectors, the model's `state()` and render-callback accessors.",
        },
        messages: {
            call: '`{{callee}}(...)` is called in JSX. JSX only sends Messages and reads `.model.ts` selectors: move this into a selector in the model file and import it.',
        },
        schema: [],
    },
    create(context) {
        let bindings = {
            modelImports: new Set(),
            stateNames: new Set(),
            sendNames: new Set(),
        }
        /** name -> expression body of `const name = () => expr` (file-wide). */
        let accessors = new Map()
        const accessorOk = new Map() // memo; `false` while visiting breaks cycles
        const accessorAllowed = (name) => {
            if (accessorOk.has(name)) return accessorOk.get(name)
            accessorOk.set(name, false)
            let ok = true
            const walk = (n) => {
                if (!ok) return
                if (n.type === 'CallExpression' && !allowed(n)) ok = false
                forEachChild(n, walk)
            }
            walk(accessors.get(name))
            accessorOk.set(name, ok)
            return ok
        }
        const allowed = (node) => {
            const callee = unwrap(node.callee)
            const noArgs = node.arguments.length === 0
            if (isSendCallee(callee, bindings.sendNames)) return true
            const root = rootIdentifierName(callee)
            if (root === undefined) return false
            if (bindings.modelImports.has(root)) return true
            if (
                callee.type === 'Identifier' &&
                noArgs &&
                bindings.stateNames.has(root)
            )
                return true
            if (!noArgs) return false
            if (
                callee.type === 'Identifier' &&
                accessors.has(root) &&
                accessorAllowed(root)
            )
                return true
            const owner = renderParamOwner(node, root)
            return owner !== undefined && isInsideJsxContainer(owner)
        }
        return {
            Program: (program) => {
                bindings = collectViewBindings(program)
                accessors = new Map()
                accessorOk.clear()
                const walk = (n) => {
                    const init =
                        n.type === 'VariableDeclarator'
                            ? unwrap(n.init)
                            : undefined
                    if (
                        init?.type === 'ArrowFunctionExpression' &&
                        n.id.type === 'Identifier' &&
                        init.params.length === 0 &&
                        init.body.type !== 'BlockStatement'
                    ) {
                        accessors.set(n.id.name, init.body)
                    }
                    forEachChild(n, walk)
                }
                walk(program)
            },
            CallExpression: (node) => {
                if (!isInsideJsxContainer(node) || allowed(node)) return
                const callee = context.sourceCode.getText(unwrap(node.callee))
                context.report({ node, messageId: 'call', data: { callee } })
            },
        }
    },
}
