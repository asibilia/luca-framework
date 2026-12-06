import { memberPropertyName, unwrap } from '../ast.js'

/**
 * Dispatch on tagged unions with `matchTag(value, { ... })`, which is
 * exhaustive by type; a `switch (x._tag)` silently falls through a forgotten
 * case. (From @foldkit/oxlint-plugin's `no-switch-on-message-tag`.)
 */
export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No `switch (x._tag)`; use `matchTag(x, { ... })` (exhaustive).',
        },
        messages: {
            switch: 'Do not switch on `_tag`. Use `matchTag(value, { Tag: (v) => ... })` so a missing case is a type error.',
        },
        schema: [],
    },
    create(context) {
        return {
            SwitchStatement: (node) => {
                const discriminant = unwrap(node.discriminant)
                if (
                    discriminant?.type === 'MemberExpression' &&
                    memberPropertyName(discriminant) === '_tag'
                ) {
                    context.report({ node, messageId: 'switch' })
                }
            },
        }
    },
}
