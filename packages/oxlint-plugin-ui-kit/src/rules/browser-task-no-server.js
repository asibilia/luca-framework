import { memberPropertyName, unwrap } from '../ast.js'

/**
 * Browser tasks (`src/browser-tasks/**`, scoped by the preset) never call
 * the app's own server: server reads are queries and writes are mutations,
 * so they are typed, decoded, cached and invalidated by the kit. Reported,
 * when the URL is a string literal (or a template whose text starts the
 * URL) that is same-origin (relative: `/x`, `./x`, `x`; not `//host` or
 * `scheme:`) or names a `/_server` path:
 *
 * - `fetch(url)` (also `window.` / `globalThis.` / `self.fetch`);
 * - `navigator.sendBeacon(url)` (also through `window` / `globalThis` / `self`);
 * - `xhr.open(method, url)` on `new XMLHttpRequest()` (inline, or a variable
 *   holding one).
 *
 * Third-party hosts (`https://www.wowhead.com/...`) are fine. A URL the
 * rule can't read (a variable, or a template that starts with an
 * expression such as `${cdn}/sim.wasm`) is not reported.
 */
const GLOBALS = new Set(['window', 'globalThis', 'self'])
const SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** The literal text of a URL argument (a template's leading text), or undefined. */
const urlText = (node) => {
    const arg = unwrap(node)
    if (arg?.type === 'Literal' && typeof arg.value === 'string')
        return arg.value
    if (arg?.type === 'TemplateLiteral') {
        const text = arg.quasis[0]?.value?.cooked ?? arg.quasis[0]?.value?.raw
        // `${host}/path`: the URL starts with an expression, so it can't be read.
        if (!text && arg.expressions.length > 0) return undefined
        return text
    }
    return undefined
}

const isServerUrl = (text) =>
    /(?:^|\/)_server(?:\/|$|\?)/.test(text) ||
    (!SCHEME.test(text) && !text.startsWith('//'))

/** Is `node` the global `name` (`name`, or `window.name` and friends)? */
const isGlobal = (node, name) => {
    const target = unwrap(node)
    if (target?.type === 'Identifier') return target.name === name
    if (target?.type !== 'MemberExpression') return false
    const object = unwrap(target.object)
    return (
        object?.type === 'Identifier' &&
        GLOBALS.has(object.name) &&
        memberPropertyName(target) === name
    )
}

const isNewXhr = (node) => {
    const target = unwrap(node)
    return (
        target?.type === 'NewExpression' &&
        isGlobal(target.callee, 'XMLHttpRequest')
    )
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                "Browser task files don't call the app's own server: no `fetch`, `XMLHttpRequest` or `navigator.sendBeacon` to a same-origin or `/_server` URL. Use a query or a mutation.",
        },
        messages: {
            server: "Browser tasks don't call the app's server. Use a query or a mutation.",
        },
        schema: [],
    },
    create(context) {
        const xhrNames = new Set()
        const check = (node, urlNode) => {
            const text = urlText(urlNode)
            if (text !== undefined && isServerUrl(text)) {
                context.report({ node, messageId: 'server' })
            }
        }
        return {
            VariableDeclarator: (node) => {
                if (node.id?.type === 'Identifier' && isNewXhr(node.init)) {
                    xhrNames.add(node.id.name)
                }
            },
            CallExpression: (node) => {
                const callee = unwrap(node.callee)
                const [first, second] = node.arguments
                if (isGlobal(callee, 'fetch')) return check(node, first)
                if (callee?.type !== 'MemberExpression') return
                const property = memberPropertyName(callee)
                if (
                    property === 'sendBeacon' &&
                    isGlobal(callee.object, 'navigator')
                ) {
                    return check(node, first)
                }
                if (property !== 'open') return
                const object = unwrap(callee.object)
                const isXhr =
                    isNewXhr(object) ||
                    (object?.type === 'Identifier' && xhrNames.has(object.name))
                if (isXhr) check(node, second)
            },
        }
    },
}
