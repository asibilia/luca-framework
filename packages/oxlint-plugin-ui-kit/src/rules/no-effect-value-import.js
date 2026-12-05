import { hasDirective, isTypeOnlyImport, moduleSourceVisitor } from '../ast.js'

/**
 * Effect stays on the server: zero Effect runtime in client chunks. Bans
 * value imports and re-exports of `effect`, `effect/*` and `@effect/*`
 * (static and dynamic). Type-only imports are erased, so they are allowed.
 *
 * `src/schemas/` (Effect Schema; the browser imports it type-only),
 * `src/server/**` and `worker/` are exempt by config (`excludeFiles` / an override turning it off); a file
 * whose prologue is `"use server"` is exempt here too, wherever it lives.
 */
const EFFECT = /^(?:effect(?:\/.*)?|@effect\/.+)$/

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No value imports of `effect` / `effect/*` / `@effect/*` outside `schemas/`, `server/**` and `worker/`; type-only imports are fine.',
        },
        messages: {
            effect: '`{{source}}` is Effect runtime and would ship to the browser. Keep Effect in `src/schemas/`, `src/server/**` and `worker/` (or a `"use server"` file); browser folders use `import type`.',
        },
        schema: [],
    },
    create(context) {
        let serverFile = false
        const visitor = moduleSourceVisitor((node, source) => {
            if (serverFile || source === undefined || !EFFECT.test(source))
                return
            if (node.type !== 'ImportExpression' && isTypeOnlyImport(node))
                return
            context.report({ node, messageId: 'effect', data: { source } })
        })
        return {
            Program: (program) => {
                serverFile = hasDirective(program.body, 'use server')
            },
            ...visitor,
        }
    },
}
