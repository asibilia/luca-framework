import { memberPropertyName, unwrap } from '../ast.js'

/**
 * Cookies only through the auth module (framework rules, "Owner
 * decisions": the session cookie is HttpOnly, Secure, SameSite=Lax and
 * D1-backed; the Worker resolves it before render). Outside the auth
 * server module, app code may not:
 *
 * - read or write `document.cookie`, or use `cookieStore`;
 * - name the `Set-Cookie` header (any string literal or object key, any
 *   case: `headers.set("Set-Cookie", ...)`, `{ "set-cookie": ... }`).
 *
 * The session cookie is HttpOnly, so browser code never sees it; server
 * code sets and clears it only through the auth module's helpers.
 *
 * Options: `{ "allow": ["<regex>", ...] }` file paths that are the auth
 * module (default: any `auth*.ts` / `session*.ts` file under a `server/`
 * or `worker/` folder, e.g. `src/server/session.ts`). Limits: a header name built at runtime (`"Set-" + "Cookie"`) or
 * reached through a third-party helper is not seen.
 */
const DEFAULT_ALLOW = [
    /(?:^|\/)(?:server|worker)\/(?:[^/]+\/)*(?:auth|session)[^/]*\.tsx?$/,
]
const SET_COOKIE = /^set-cookie$/i

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No `document.cookie`, `cookieStore` or `Set-Cookie` outside the auth server module: cookies go through the kit/server session helpers.',
        },
        messages: {
            documentCookie:
                '`document.cookie` is off limits: the session cookie is HttpOnly. Keep browser state in the model (kit `StorageRead` / `StorageWrite` for local drafts).',
            cookieStore:
                '`cookieStore` is off limits: cookies are set only by the auth server module.',
            setCookie:
                '`Set-Cookie` is written only by the auth server module (session helpers). Use them instead of setting the header here.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    allow: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const filename = (
            context.physicalFilename ??
            context.filename ??
            ''
        ).replaceAll('\\', '/')
        const extra = context.options?.[0]?.allow
        const allow = extra ? extra.map((p) => new RegExp(p)) : DEFAULT_ALLOW
        if (allow.some((re) => re.test(filename))) return {}
        return {
            MemberExpression: (node) => {
                const object = unwrap(node.object)
                if (
                    memberPropertyName(node) === 'cookie' &&
                    object?.type === 'Identifier' &&
                    object.name === 'document'
                ) {
                    context.report({ node, messageId: 'documentCookie' })
                }
            },
            Identifier: (node) => {
                if (node.name !== 'cookieStore') return
                const parent = node.parent
                if (
                    parent?.type === 'MemberExpression' &&
                    parent.property === node &&
                    !parent.computed
                ) {
                    // `window.cookieStore` / `globalThis.cookieStore`
                    const obj = unwrap(parent.object)
                    if (
                        obj?.type === 'Identifier' &&
                        /^(?:window|globalThis|self)$/.test(obj.name)
                    ) {
                        context.report({ node, messageId: 'cookieStore' })
                    }
                    return
                }
                if (
                    parent?.type === 'Property' &&
                    parent.key === node &&
                    !parent.computed
                )
                    return
                context.report({ node, messageId: 'cookieStore' })
            },
            Literal: (node) => {
                if (
                    typeof node.value === 'string' &&
                    SET_COOKIE.test(node.value)
                ) {
                    context.report({ node, messageId: 'setCookie' })
                }
            },
            TemplateLiteral: (node) => {
                if (
                    node.expressions.length === 0 &&
                    SET_COOKIE.test(node.quasis[0]?.value?.cooked ?? '')
                ) {
                    context.report({ node, messageId: 'setCookie' })
                }
            },
        }
    },
}
