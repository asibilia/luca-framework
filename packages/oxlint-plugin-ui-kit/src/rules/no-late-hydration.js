import { calleeName, jsxTagName, moduleSourceVisitor, unwrap } from '../ast.js'

/**
 * No late hydration (framework-rules.md, "Island wake"; solidjs/solid#3845):
 * every island root hydrates at page load in one task, and a lazy island is
 * a client-only render over real server HTML. Hydrating a second root later
 * silently replaces its server DOM. Only the kit decides when roots
 * hydrate, so app code may not touch the hydration primitives:
 *
 * - importing `hydrate`, `Hydration`, `NoHydration` (from any module,
 *   including a kit re-export);
 * - using them anyway (`hydrate(...)`, `<Hydration>`, `<NoHydration>`,
 *   `web.hydrate(...)` / `<web.NoHydration>` through a namespace import).
 *
 * - touching Solid's private hydration global `_$HY` (`window._$HY`,
 *   `globalThis["_$HY"]`): client navigation's one reset of it lives in the
 *   kit (`hydration-reset.ts`), pinned by a test that fails on a Solid
 *   upgrade; a second copy in app code would not be.
 *
 * The page's `<NoHydration>` wrapper and each `<Island>`'s `<Hydration id>`
 * belong to the kit (`<StaticPage>` / the router, `<Island>`).
 */
const NAMES = new Set(['hydrate', 'Hydration', 'NoHydration'])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'App code may not use `hydrate`, `<Hydration>` or `<NoHydration>`: the kit hydrates island roots at load in one task (no late hydration).',
        },
        messages: {
            hy: '`_$HY` is Solid\'s private hydration state: only the kit\'s client navigation touches it (`hydration-reset.ts`, pinned to the Solid version). Use client-navigation sections (`navigation: { client: "app" }`) and `<Island persist>`.',
            hydration:
                '`{{name}}` is kit-only. Island roots hydrate at load in one task; a lazy island is a client-only render (no late hydration, solidjs/solid#3845). Use `<Island>`.',
        },
        schema: [],
    },
    create(context) {
        const report = (node, name) =>
            context.report({ node, messageId: 'hydration', data: { name } })
        const imports = moduleSourceVisitor((node) => {
            if (node.type === 'ImportExpression') return
            for (const s of node.specifiers ?? []) {
                const imported =
                    s.type === 'ImportSpecifier'
                        ? (s.imported?.name ?? s.imported?.value)
                        : undefined
                const exported =
                    s.type === 'ExportSpecifier'
                        ? (s.local?.name ?? s.local?.value)
                        : undefined
                const name = imported ?? exported
                if (NAMES.has(name)) report(s, name)
            }
        })
        const imported = new Set()
        const namespaces = new Set()
        return {
            ...imports,
            Identifier: (node) => {
                if (node.name === '_$HY')
                    context.report({ node, messageId: 'hy' })
            },
            Literal: (node) => {
                if (node.value === '_$HY')
                    context.report({ node, messageId: 'hy' })
            },
            ImportDeclaration: (node) => {
                imports.ImportDeclaration(node)
                for (const s of node.specifiers ?? []) {
                    const name = s.imported?.name ?? s.imported?.value
                    if (s.type === 'ImportSpecifier' && NAMES.has(name))
                        imported.add(s.local.name)
                    if (s.type === 'ImportNamespaceSpecifier')
                        namespaces.add(s.local.name)
                }
            },
            CallExpression: (node) => {
                const callee = unwrap(node.callee)
                const name = calleeName(callee)
                if (name !== 'hydrate') return
                // A bare `hydrate(...)` imported above was already reported at its import.
                if (callee.type === 'Identifier' && imported.has(callee.name))
                    return
                if (callee.type === 'Identifier') return report(node, 'hydrate')
                // `web.hydrate(...)` through a namespace import (not any `.hydrate()` method).
                const object = unwrap(callee.object)
                if (
                    object?.type === 'Identifier' &&
                    namespaces.has(object.name)
                )
                    report(node, 'hydrate')
            },
            JSXOpeningElement: (node) => {
                const tag = jsxTagName(node)
                if (tag !== 'Hydration' && tag !== 'NoHydration') return
                if (imported.has(tag)) return
                report(node, tag)
            },
            JSXMemberExpression: (node) => {
                if (node.parent?.type !== 'JSXOpeningElement') return
                const name = node.property?.name
                const object =
                    node.object?.type === 'JSXIdentifier'
                        ? node.object.name
                        : undefined
                if (
                    (name === 'Hydration' || name === 'NoHydration') &&
                    namespaces.has(object)
                )
                    report(node, name)
            },
        }
    },
}
