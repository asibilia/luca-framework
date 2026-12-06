import { memberPropertyName, unwrap } from '../ast.js'

/**
 * App code never opens a raw `WebSocket`: live data reaches models through
 * kit subscriptions (`channel(...)`, `presence(...)`) and live rooms, which
 * own reconnects with backoff, one shared socket per room per page,
 * decoding, and teardown when the subscription leaves the list. Reported:
 * `new WebSocket(...)`, `WebSocket(...)`, and the same through
 * `window` / `globalThis` / `self`. The Worker side (`WebSocketPair`,
 * Durable Object `acceptWebSocket`) is not a client socket and is not
 * reported.
 */
const GLOBALS = new Set(['window', 'globalThis', 'self'])

const isWebSocketRef = (callee) => {
    const target = unwrap(callee)
    if (target?.type === 'Identifier') return target.name === 'WebSocket'
    if (target?.type !== 'MemberExpression') return false
    const object = unwrap(target.object)
    return (
        object?.type === 'Identifier' &&
        GLOBALS.has(object.name) &&
        memberPropertyName(target) === 'WebSocket'
    )
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'App code opens no raw `WebSocket`; use kit subscriptions (`channel`, `presence`) and live rooms.',
        },
        messages: {
            socket: 'Raw `WebSocket` in app code. Subscribe from a model (`subscriptions: [channel({ url, decode, toMessage })]`) or use a kit live room; the kit owns reconnects, sharing and teardown.',
        },
        schema: [],
    },
    create(context) {
        const check = (node) => {
            if (isWebSocketRef(node.callee))
                context.report({ node, messageId: 'socket' })
        }
        return { NewExpression: check, CallExpression: check }
    },
}
