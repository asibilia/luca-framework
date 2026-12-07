import { jsxAttributeName, jsxTagName, unwrap } from '../ast.js'

/**
 * `persist` keeps an island alive across client navigation
 * (`packages/ui-kit/docs/ui-kit-page-transitions.md`). It is an `<Island of={...}>` option (a page
 * island from the island table, keyed by name + props), written as a
 * plain flag:
 *
 * - only on `<Island of>` (not on a nested `<Island load>`, which lives and
 *   dies with its host island, nor on any other component);
 * - `persist` or `persist={true}`: a computed value would make which
 *   islands survive a runtime decision the static page can't show.
 */
export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '`persist` only on `<Island of>`, as a plain flag (`persist` / `persist={true}`).',
        },
        messages: {
            notPageIsland:
                '`persist` belongs on a page island (`<Island of={islands.x} persist>`): only those survive client navigation. {{where}}',
            notFlag:
                'Write `persist` as a plain flag (`persist` or `persist={true}`), not a computed value.',
        },
        schema: [],
    },
    create(context) {
        return {
            JSXAttribute: (attribute) => {
                if (jsxAttributeName(attribute) !== 'persist') return
                const opening = attribute.parent
                const tag = jsxTagName(opening)
                const isIsland = tag === 'Island'
                const hasOf = opening.attributes?.some(
                    (a) =>
                        a.type === 'JSXAttribute' &&
                        jsxAttributeName(a) === 'of'
                )
                if (!isIsland || !hasOf) {
                    context.report({
                        node: attribute,
                        messageId: 'notPageIsland',
                        data: {
                            where: isIsland
                                ? 'A nested `<Island load>` lives and dies with its host island.'
                                : `\`<${tag}>\` is not an island.`,
                        },
                    })
                    return
                }
                if (attribute.value === null || attribute.value === undefined)
                    return
                const expression = unwrap(
                    attribute.value.expression ?? attribute.value
                )
                if (
                    !(
                        expression?.type === 'Literal' &&
                        expression.value === true
                    )
                ) {
                    context.report({ node: attribute, messageId: 'notFlag' })
                }
            },
        }
    },
}
