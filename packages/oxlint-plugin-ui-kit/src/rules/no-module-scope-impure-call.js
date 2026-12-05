import { isInsideFunction, staticMemberPath, unwrap } from '../ast.js'

/**
 * workerd freezes time and randomness in global scope, so these return a
 * fixed value at module load and the result is shared by every request:
 * `new Date()`, `Date.now()`, `Math.random()`, `performance.now()`,
 * `crypto.randomUUID()`, `crypto.getRandomValues()` outside any function.
 */
const IMPURE_CALLS = new Set([
    'Date.now',
    'Math.random',
    'performance.now',
    'crypto.randomUUID',
    'crypto.getRandomValues',
])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No `new Date()`, `Date.now()`, `Math.random()` (or other clock/random calls) at module scope in server code.',
        },
        messages: {
            impure: '`{{what}}` at module scope runs once per isolate (workerd freezes time there) and is shared by every request. Call it inside the request handler.',
        },
        schema: [],
    },
    create(context) {
        const report = (node, what) => {
            if (!isInsideFunction(node))
                context.report({ node, messageId: 'impure', data: { what } })
        }
        return {
            CallExpression: (node) => {
                const path = staticMemberPath(node.callee)
                if (path !== undefined && IMPURE_CALLS.has(path))
                    report(node, `${path}()`)
            },
            NewExpression: (node) => {
                const callee = unwrap(node.callee)
                if (
                    callee?.type === 'Identifier' &&
                    callee.name === 'Date' &&
                    node.arguments.length === 0
                ) {
                    report(node, 'new Date()')
                }
            },
        }
    },
}
