import { isTypeOnlyImport, moduleSourceVisitor } from '../ast.js'

/**
 * `.model.ts` files (`src/models/`) are pure logic: no Solid, no DOM
 * framework, no Effect. Flags runtime imports (type-only imports are erased
 * and allowed) of `solid-js`, `@solidjs/*`, `effect`, `effect/*`, relative
 * `.tsx` files (JSX pulls in the Solid runtime), and every kit subpath but
 * `@alecsibilia/ui-kit/logic` and `@alecsibilia/ui-kit/live` (the others
 * reach Solid, Effect or the DOM; the bare package name has no entry).
 * `options.banned` adds more specifier regexes.
 *
 * Direct imports only: a lint rule sees one file, so a model that reaches
 * Effect through a plain `.ts` helper is caught by the whole-graph check
 * (`bunx ui-kit check`), not here. `layer-imports` checks the same row of
 * the import matrix for app folders.
 */
const DEFAULT_BANNED = [
    /^solid-js(?:\/.*)?$/,
    /^@solidjs\/.+$/,
    /^effect(?:\/.*)?$/,
    /^\.{1,2}\/.*\.tsx$/,
    /^@alecsibilia\/ui-kit(?:$|\/(?!(?:logic|live)$))/,
]

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '`.model.ts` imports nothing from Solid, `@solidjs/*`, Effect, `.tsx` files, kit subpaths other than `/logic` and `/live`, or configured entries at runtime.',
        },
        messages: {
            impure: '`.model.ts` files are pure logic and may not import `{{source}}` at runtime. Use `@alecsibilia/ui-kit/logic` (or `/live`), or `import type` for types.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    banned: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const extra = (context.options?.[0]?.banned ?? []).map(
            (pattern) => new RegExp(pattern)
        )
        const banned = [...DEFAULT_BANNED, ...extra]
        return moduleSourceVisitor((node, source) => {
            if (source === undefined || isTypeOnlyImport(node)) return
            if (banned.some((re) => re.test(source))) {
                context.report({ node, messageId: 'impure', data: { source } })
            }
        })
    },
}
