import { locate, locateImport, targetBase } from '../app-layout.js'
import { filenameOf, moduleSource, unwrap } from '../ast.js'

/**
 * The tables' thunks point at the right kind of file (directory-structure.md,
 * section 4):
 *
 * - in `src/routes.ts`, every `import("...")` is a page: a `-page.tsx` file
 *   in `src/pages/`;
 * - in `src/islands.ts`, every `import("...")` is an island module in
 *   `src/islands/`. An entry with `wake: "load"` (hydrated at page load)
 *   points at a `-island.tsx` file; any other wake (`"visible"`,
 *   `"interaction"`, `"idle"`: client-only) at a `-island.lazy.tsx` file.
 *   A `wake` the rule can't read (not a string literal) only checks the
 *   folder;
 * - in `src/browser-tasks.ts`, every `import("...")` is a browser task: a
 *   `.task.lazy.ts` file in `src/browser-tasks/`.
 *
 * The target must be in the same app (the same `src/`). One AST: cheap and
 * robust. Non-relative specifiers are not checked.
 */
const PAGE = /-page$/
const HYDRATED = /-island$/
const LAZY_ISLAND = /-island\.lazy$/
const TASK = /\.task\.lazy$/
const TABLES_CHECKED = new Set(['routes', 'islands', 'browser-tasks'])

const propertyName = (p) =>
    p?.type === 'Property' && !p.computed
        ? (p.key.name ?? p.key.value)
        : undefined

/** The literal `wake` of the island table entry around a `load` thunk, if any. */
const wakeOf = (node) => {
    for (let a = node.parent; a; a = a.parent) {
        if (a.type !== 'Property' || propertyName(a) !== 'load') continue
        const entry = a.parent
        if (entry?.type !== 'ObjectExpression') return undefined
        const wake = entry.properties.find((p) => propertyName(p) === 'wake')
        const value = wake && unwrap(wake.value)
        return value?.type === 'Literal' && typeof value.value === 'string'
            ? value.value
            : undefined
    }
    return undefined
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '`routes.ts` thunks point into `pages/` (`-page.tsx`); `islands.ts` thunks point into `islands/`: `-island.tsx` for `wake: "load"`, `-island.lazy.tsx` for client-only wakes; `browser-tasks.ts` thunks point at `browser-tasks/*.task.lazy.ts`.',
        },
        messages: {
            task: '`{{source}}` is not a browser task. Browser task table thunks point at a `.task.lazy.ts` file in `src/browser-tasks/`.',
            route: '`{{source}}` is not a page. Route table thunks point at a `-page.tsx` file in `src/pages/`.',
            island: '`{{source}}` is not an island module. Island table thunks point at a file in `src/islands/` (`-island.tsx` or `-island.lazy.tsx`).',
            hydrated:
                '`wake: "load"` hydrates the island at page load, so its module is a hydrated island: `-island.tsx` (not `{{source}}`).',
            lazy: '`wake: "{{wake}}"` renders the island client-only, so its module is a lazy island: `-island.lazy.tsx` (not `{{source}}`).',
        },
        schema: [],
    },
    create(context) {
        const where = locate(filenameOf(context))
        if (where?.area !== 'src' || where.layer !== 'table') return {}
        if (!TABLES_CHECKED.has(where.name)) return {}
        const filename = filenameOf(context)
        return {
            ImportExpression: (node) => {
                const source = moduleSource(node)
                const located = locateImport(filename, source)
                if (!located) return
                const target =
                    located.where?.src === where.src ? located.where : undefined
                const base = targetBase(located.target)
                if (where.name === 'browser-tasks') {
                    if (target?.layer !== 'browser-tasks' || !TASK.test(base)) {
                        context.report({
                            node,
                            messageId: 'task',
                            data: { source },
                        })
                    }
                    return
                }
                if (where.name === 'routes') {
                    if (target?.layer !== 'pages' || !PAGE.test(base)) {
                        context.report({
                            node,
                            messageId: 'route',
                            data: { source },
                        })
                    }
                    return
                }
                const isIsland = HYDRATED.test(base) || LAZY_ISLAND.test(base)
                if (target?.layer !== 'islands' || !isIsland) {
                    return context.report({
                        node,
                        messageId: 'island',
                        data: { source },
                    })
                }
                const wake = wakeOf(node)
                if (wake === undefined) return
                if (wake === 'load' && !HYDRATED.test(base)) {
                    context.report({
                        node,
                        messageId: 'hydrated',
                        data: { source },
                    })
                } else if (wake !== 'load' && !LAZY_ISLAND.test(base)) {
                    context.report({
                        node,
                        messageId: 'lazy',
                        data: { source, wake },
                    })
                }
            },
        }
    },
}
