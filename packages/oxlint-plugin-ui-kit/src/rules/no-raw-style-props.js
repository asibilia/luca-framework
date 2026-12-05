/**
 * Closed kit: kit pieces take tokens, not `class` / `className` /
 * `classList` / `style` (nor `class:` / `style:` namespaced props). tsc
 * rejects raw tags; this catches the props, including through spreads tsc
 * can't see.
 */
const BANNED = new Set(['class', 'className', 'classList', 'style'])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No raw `class` / `className` / `classList` / `style` props in app JSX; use kit tokens.',
        },
        messages: {
            banned: '`{{name}}` is not allowed in app JSX: kit pieces take tokens (tone, size, gap, ...). Add a token to the kit instead.',
        },
        schema: [],
    },
    create(context) {
        return {
            JSXAttribute: (node) => {
                const name =
                    node.name.type === 'JSXIdentifier'
                        ? node.name.name
                        : node.name.type === 'JSXNamespacedName'
                          ? node.name.namespace.name
                          : undefined
                if (name !== undefined && BANNED.has(name)) {
                    context.report({
                        node,
                        messageId: 'banned',
                        data: { name: context.sourceCode.getText(node.name) },
                    })
                }
            },
        }
    },
}
