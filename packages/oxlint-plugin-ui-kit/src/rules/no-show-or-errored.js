import { jsxTagName } from '../ast.js'

/**
 * Branching in app code is `<Match>` only; page errors go through
 * `<PageBoundary>` / `<Query error>`. Bans `<Show>` / `<Errored>` elements and
 * importing `Show` / `Errored` from anywhere.
 */
const BANNED = new Map([
    ['Show', '<Match on={...}>'],
    ['Errored', '<PageBoundary> or <Query error={...}>'],
])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'App code may not use `<Show>` or `<Errored>`; branch with `<Match>`, catch with `<PageBoundary>`.',
        },
        messages: {
            banned: '`{{name}}` is not available to app code. Use {{instead}}.',
        },
        schema: [],
    },
    create(context) {
        const report = (node, name) =>
            context.report({
                node,
                messageId: 'banned',
                data: { name, instead: BANNED.get(name) },
            })
        return {
            JSXOpeningElement: (node) => {
                const name = jsxTagName(node)
                if (name !== undefined && BANNED.has(name)) report(node, name)
            },
            ImportSpecifier: (node) => {
                const imported =
                    node.imported.type === 'Identifier'
                        ? node.imported.name
                        : node.imported.value
                if (BANNED.has(imported)) report(node, imported)
            },
        }
    },
}
