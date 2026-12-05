import {
    calleeName,
    filenameOf,
    isInsideFunction,
    isIslandModule,
    unwrap,
} from '../ast.js'

/**
 * Islands share state only through the kit's page models
 * (framework-rules.md, "Islands everywhere"): a model created once per page
 * by the kit, looked up by each island (`usePageModel(def)`). Two ways
 * around it are reported:
 *
 * - **A model or reactive primitive at module scope** (`createModel`,
 *   `createSignal`, `createStore`, `createMutable`, `createRoot`,
 *   `createProjection`, `createOptimistic`), in any app file: a module-level
 *   store is shared by every island that imports it, outlives the page and,
 *   on the server, every request in the isolate.
 * - **An island module that exports values** besides its default component
 *   (`export const store = ...`, `export function helper`, `export { x }`,
 *   `export * from`): another island importing them shares state (or code)
 *   behind the page model's back. Types are fine. Shared logic goes in a
 *   `.model.ts`; shared state in a page model.
 * - **A page model defined inside a function** (`definePageModel(...)` in a
 *   component or helper): the kit keys each page's instance by the
 *   definition object, so a definition made per call gives every island its
 *   own model and nothing is shared. Define it once at module scope (a
 *   `*.page-model.ts`).
 *
 * Limit: a module-level store in a plain `.ts` file that islands import is
 * caught only by the first check (when built with one of the calls above)
 * or by `no-module-level-mutable-state` (empty caches, runtime mutation).
 */
const STATE_CALLS = new Set([
    'createModel',
    'createSignal',
    'createStore',
    'createMutable',
    'createRoot',
    'createProjection',
    'createOptimistic',
])

const isTypeDeclaration = (declaration) =>
    declaration?.type === 'TSTypeAliasDeclaration' ||
    declaration?.type === 'TSInterfaceDeclaration' ||
    (declaration?.type === 'TSEnumDeclaration' && declaration.const) ||
    declaration?.declare === true

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                "Islands share state only through the kit's page models: no module-level models/signals, page model definitions at module scope, and island modules export only their default component.",
        },
        messages: {
            moduleState:
                '`{{name}}(...)` at module scope is state shared by every importer (and every request on the server). Islands share state through a page model (`usePageModel(def)`); create local state inside the component.',
            defInFunction:
                '`definePageModel(...)` inside a function makes a new definition per call, so islands stop sharing one model (the kit keys page models by definition). Define it once at module scope (a `*.page-model.ts`).',
            islandExport:
                'An island module exports only its default component (and types). `{{name}}` would let another island share state or code behind the page model: put logic in a `.model.ts`, shared state in a page model.',
        },
        schema: [],
    },
    create(context) {
        const islandModule = isIslandModule(filenameOf(context))
        const reportExport = (node, name) =>
            context.report({ node, messageId: 'islandExport', data: { name } })
        return {
            CallExpression: (node) => {
                const name = calleeName(node.callee)
                if (name === 'definePageModel' && isInsideFunction(node)) {
                    context.report({ node, messageId: 'defInFunction' })
                    return
                }
                if (
                    !STATE_CALLS.has(name) ||
                    unwrap(node.callee)?.type !== 'Identifier'
                )
                    return
                if (isInsideFunction(node)) return
                context.report({
                    node,
                    messageId: 'moduleState',
                    data: { name },
                })
            },
            ExportNamedDeclaration: (node) => {
                if (!islandModule || node.exportKind === 'type') return
                const declaration = node.declaration
                if (declaration) {
                    if (isTypeDeclaration(declaration)) return
                    if (declaration.type === 'VariableDeclaration') {
                        for (const d of declaration.declarations) {
                            reportExport(
                                d,
                                d.id.type === 'Identifier'
                                    ? d.id.name
                                    : 'a binding'
                            )
                        }
                        return
                    }
                    reportExport(node, declaration.id?.name ?? 'a declaration')
                    return
                }
                for (const s of node.specifiers ?? []) {
                    if (s.exportKind === 'type') continue
                    const exported = s.exported?.name ?? s.exported?.value
                    if (exported === 'default') continue
                    reportExport(s, exported)
                }
            },
            ExportAllDeclaration: (node) => {
                if (!islandModule || node.exportKind === 'type') return
                reportExport(node, 'export *')
            },
        }
    },
}
