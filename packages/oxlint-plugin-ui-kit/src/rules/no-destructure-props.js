import {
    ancestors,
    destructuringPattern,
    isComponent,
    isFunction,
    isInsideJsxContainer,
    paramIdentifierName,
    rootIdentifierName,
} from '../ast.js'

/**
 * Solid's reactivity trap (same idea as eslint-plugin-solid `no-destructure`):
 * destructuring reads a reactive value once. Bans destructured component
 * params, destructured params of callbacks inside JSX, and destructuring
 * `props` / a component or JSX-callback param in a body. Destructuring plain
 * values (imports, constants, `[state, send]`, helper params) stays allowed.
 */
const isGuardingFunction = (fn) => isComponent(fn) || isInsideJsxContainer(fn)

/** Names whose destructuring is banned at `node`: params of enclosing components / JSX callbacks, plus `props`. */
const guardedNames = (node) => {
    const names = new Set()
    for (const a of ancestors(node)) {
        if (!isFunction(a) || !isGuardingFunction(a)) continue
        names.add('props')
        for (const param of a.params) {
            const name = paramIdentifierName(param)
            if (name) names.add(name)
        }
    }
    return names
}

const checkParams = (context) => (fn) => {
    const inJsx = isInsideJsxContainer(fn)
    if (!inJsx && !isComponent(fn)) return
    for (const param of fn.params) {
        if (destructuringPattern(param)) {
            context.report({
                node: param,
                messageId: inJsx ? 'callbackParam' : 'componentParam',
            })
        }
    }
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No destructuring of component props, JSX callback params, or `props` in bodies (reads reactive values once).',
        },
        messages: {
            componentParam:
                'Destructured component props read each prop once and lose updates. Take `props` and read `props.x`.',
            callbackParam:
                'Destructured param in a JSX callback reads the value once and loses updates. Take `s` and read `s.x`.',
            body: 'Destructuring `{{name}}` reads its reactive fields once and loses updates. Read `{{name}}.x` where you use it.',
        },
        schema: [],
    },
    create(context) {
        const params = checkParams(context)
        return {
            FunctionDeclaration: params,
            FunctionExpression: params,
            ArrowFunctionExpression: params,
            VariableDeclarator: (node) => {
                if (
                    node.id.type !== 'ObjectPattern' &&
                    node.id.type !== 'ArrayPattern'
                )
                    return
                const root = rootIdentifierName(node.init)
                if (root === undefined) return
                if (guardedNames(node).has(root)) {
                    context.report({
                        node,
                        messageId: 'body',
                        data: { name: root },
                    })
                }
            },
        }
    },
}
