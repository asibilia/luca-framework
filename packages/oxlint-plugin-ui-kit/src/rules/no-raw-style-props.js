import { locate } from '../app-layout.js'
import { filenameOf } from '../ast.js'

/**
 * Closed kit: kit pieces take tokens, not `class` / `className` /
 * `classList` / `style` (nor `class:` / `style:` namespaced props). tsc
 * rejects raw tags; this catches the props, including through spreads tsc
 * can't see. App components (`src/components/`) may set `class` (app
 * stylesheet classes over token variables), but never `style`: the app
 * never leans on `style-src-attr 'unsafe-inline'`.
 */
const BANNED = new Set(['class', 'className', 'classList', 'style'])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No raw `class` / `className` / `classList` / `style` props in app JSX; use kit tokens. App components in `src/components/` may set `class`, never `style`.',
        },
        messages: {
            banned: '`{{name}}` is not allowed in app JSX: kit pieces take tokens (tone, size, gap, ...). Add a token to the kit, or style an app component in `src/components/` with `class`.',
            component:
                '`{{name}}` is not allowed in app components: set `class` to an app stylesheet class that uses only token variables.',
        },
        schema: [],
    },
    create(context) {
        const inComponents = locate(filenameOf(context))?.layer === 'components'
        return {
            JSXAttribute: (node) => {
                const plain = node.name.type === 'JSXIdentifier'
                const name = plain
                    ? node.name.name
                    : node.name.type === 'JSXNamespacedName'
                      ? node.name.namespace.name
                      : undefined
                if (name === undefined || !BANNED.has(name)) return
                if (inComponents && plain && name === 'class') return
                context.report({
                    node,
                    messageId: inComponents ? 'component' : 'banned',
                    data: { name: context.sourceCode.getText(node.name) },
                })
            },
        }
    },
}
