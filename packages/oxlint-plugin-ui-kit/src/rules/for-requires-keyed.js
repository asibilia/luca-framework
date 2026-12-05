import { jsxTagName } from '../ast.js'

/**
 * Every `<For>` is keyed by a stable id: `keyed={(row) => row.id}` or a named
 * key function (`keyed={byId}`), never `true` / `false` / missing, so rebuilt
 * arrays update rows in place instead of remounting them (rule 1).
 */
const isKeyFunction = (attr) => {
    const value = attr.value
    if (value?.type !== 'JSXExpressionContainer') return false
    const type = value.expression.type
    return type === 'ArrowFunctionExpression' || type === 'Identifier'
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '`<For>` must have `keyed={(row) => row.id}` (a key function, not a boolean).',
        },
        messages: {
            missing:
                '`<For>` without `keyed` remounts every row when the array is rebuilt. Add `keyed={(row) => row.id}`.',
            notFunction:
                '`keyed` must be a key function (`(row) => row.id` or a named one), not `{{value}}`.',
        },
        schema: [],
    },
    create(context) {
        return {
            JSXOpeningElement: (node) => {
                if (jsxTagName(node) !== 'For') return
                const keyed = node.attributes.find(
                    (a) =>
                        a.type === 'JSXAttribute' &&
                        a.name.type === 'JSXIdentifier' &&
                        a.name.name === 'keyed'
                )
                if (!keyed) {
                    context.report({ node, messageId: 'missing' })
                } else if (!isKeyFunction(keyed)) {
                    context.report({
                        node: keyed,
                        messageId: 'notFunction',
                        data: {
                            value: context.sourceCode.getText(
                                keyed.value ?? keyed
                            ),
                        },
                    })
                }
            },
        }
    },
}
