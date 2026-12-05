import { isTypeOnlyImport, moduleSourceVisitor } from '../ast.js'

/**
 * Client-only code (islands, CodeMirror, `?raw` source text) never lands in
 * the server bundle or the shared client entry. So lazy modules (a `.lazy`
 * suffix: a client-only island `*-island.lazy.tsx`, or a `*.lazy.ts` chunk in
 * `lib/` or `islands/`), `?raw` imports, and any module matching
 * `options.lazyModules` (regexes on the import source) may only be reached
 * through a dynamic `import()`, which makes them their own chunk. Type-only
 * imports are erased and allowed.
 *
 * A lazy module may itself import `?raw` and other `.lazy` modules
 * statically (it is already its own chunk): files whose name has the `.lazy` suffix or matches a
 * `lazyModules` pattern are exempt from the `?raw` check. Limit: the rule cannot
 * prove that every importer of a lazy module is dynamic unless every
 * importer is linted too (they are, with this rule on).
 */
const LAZY = /\.lazy(?:\.[cm]?[jt]sx?)?$/
const RAW = /\?raw$/

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '`.lazy` modules (`*-island.lazy.tsx`, `*.lazy.ts`), `?raw` and configured lazy modules may only be imported with a dynamic `import()`.',
        },
        messages: {
            staticImport:
                '`{{source}}` is client-only ({{kind}}) and must stay out of the server bundle and the shared client entry. Load it with a dynamic `import()` (e.g. an `<Island load={() => import(...)}>` or a query loader).',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    lazyModules: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const lazy = (context.options?.[0]?.lazyModules ?? []).map(
            (p) => new RegExp(p)
        )
        const filename = context.filename ?? context.getFilename?.() ?? ''
        const selfIsLazy =
            LAZY.test(filename) || lazy.some((re) => re.test(filename))
        const kindOf = (source) => {
            if (LAZY.test(source)) {
                if (/-island\.lazy/.test(source)) return 'a client-only island'
                // A lazy chunk split over several `.lazy` files stays one
                // chunk: a lazy module may import another statically.
                return selfIsLazy ? undefined : 'a lazy module'
            }
            if (RAW.test(source))
                return selfIsLazy ? undefined : '`?raw` source text'
            if (lazy.some((re) => re.test(source))) return 'a lazy module'
            return undefined
        }
        return moduleSourceVisitor((node, source) => {
            if (
                source === undefined ||
                node.type === 'ImportExpression' ||
                isTypeOnlyImport(node)
            )
                return
            const kind = kindOf(source)
            if (kind !== undefined)
                context.report({
                    node,
                    messageId: 'staticImport',
                    data: { source, kind },
                })
        })
    },
}
