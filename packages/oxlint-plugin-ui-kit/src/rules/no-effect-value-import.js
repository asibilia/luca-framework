import { locate } from '../app-layout.js'
import {
    filenameOf,
    hasDirective,
    isTypeOnlyImport,
    moduleSourceVisitor,
} from '../ast.js'

/**
 * Effect stays on the server: zero Effect runtime in first-load client
 * chunks. Bans value imports and re-exports of `effect`, `effect/*` and
 * `@effect/*` (static and dynamic). Type-only imports are erased, so they
 * are allowed.
 *
 * `src/schemas/` (Effect Schema; the browser imports it type-only),
 * `src/server/**` and `worker/` are exempt by config (`excludeFiles` / an
 * override turning it off); a file whose prologue is `"use server"` is
 * exempt here too, wherever it lives. Browser tasks
 * (`src/browser-tasks/**`) are exempt here: each is its own chunk, loaded
 * only when the task first runs, so Effect never reaches the first load.
 */
const EFFECT = /^(?:effect(?:\/.*)?|@effect\/.+)$/

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No value imports of `effect` / `effect/*` / `@effect/*` outside `schemas/`, `server/**`, `worker/` and `browser-tasks/`; type-only imports are fine.',
        },
        messages: {
            effect: '`{{source}}` is Effect runtime and would ship to the browser. Keep Effect in `src/schemas/`, `src/server/**`, `worker/` (or a `"use server"` file) and browser task files (`src/browser-tasks/`); other browser folders use `import type`.',
        },
        schema: [],
    },
    create(context) {
        const where = locate(filenameOf(context))
        if (where?.area === 'src' && where.layer === 'browser-tasks') return {}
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
