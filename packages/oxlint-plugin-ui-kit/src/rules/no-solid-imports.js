import { moduleSourceVisitor } from '../ast.js'

/**
 * Closed kit: app code reaches Solid only through the kit (`@alecsibilia/ui-kit/view`, `/ui`, ...).
 * Bans every import or re-export of `solid-js`, `solid-js/*` and
 * `@solidjs/*` (type-only imports too: the kit re-exports the types apps need).
 */
const SOLID = /^(?:solid-js(?:\/.*)?|@solidjs\/.+)$/

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'App code may not import `solid-js` or `@solidjs/*`; use the kit (`@alecsibilia/ui-kit/view`, `/ui`).',
        },
        messages: {
            solid: 'App code may not import `{{source}}`. Use the kit (`@alecsibilia/ui-kit/view`, `/ui`); if the kit lacks the piece, add it to the kit.',
        },
        schema: [],
    },
    create(context) {
        return moduleSourceVisitor((node, source) => {
            if (source !== undefined && SOLID.test(source)) {
                context.report({ node, messageId: 'solid', data: { source } })
            }
        })
    },
}
