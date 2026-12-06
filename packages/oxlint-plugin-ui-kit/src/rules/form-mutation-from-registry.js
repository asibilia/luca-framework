import { isKitSource } from '../app-layout.js'
import { jsxTagName, moduleSource, rootIdentifierName, unwrap } from '../ast.js'

/**
 * Forms only through the kit (framework rules, "Owner decisions": the kit's
 * `<Form>` is bound to a registered mutation, so it posts without JS and
 * its field errors come from the mutation's typed `ValidationFailed`).
 * Raw `<form>` is already a tsc error in app code (closed JSX); this rule
 * checks the binding:
 *
 * - every `<Form>` has a `mutation={...}` attribute;
 * - its root identifier is imported (as a value) from a `*.mutations.ts`
 *   registry file: `mutation={plannerMutations.saveDraft}`.
 *
 * `<Form>` is the kit's: the tag `Form`, or a local alias of `Form`
 * imported from the kit (`@alecsibilia/ui-kit/view`). Limits: a registry re-exported through a plain
 * file is reported (import it from the `.mutations.ts` file); the rule
 * does not check that the member exists (tsc does).
 */
const MUTATIONS_SOURCE = /\.mutations(?:\.[cm]?[jt]sx?)?$/

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '`<Form mutation={...}>` must name a mutation from a `*.mutations.ts` registry (imported, not built locally).',
        },
        messages: {
            missing:
                '`<Form>` needs `mutation={registry.key}` from a `*.mutations.ts` registry.',
            notRegistry:
                '`<Form mutation>` must reference a mutation registry imported from a `*.mutations.ts` file (`mutation={featureMutations.key}`), not `{{name}}`.',
        },
        schema: [],
    },
    create(context) {
        const registryNames = new Set()
        const formNames = new Set(['Form'])
        return {
            ImportDeclaration: (node) => {
                const source = moduleSource(node)
                if (typeof source !== 'string' || node.importKind === 'type')
                    return
                for (const s of node.specifiers ?? []) {
                    if (s.type === 'ImportSpecifier' && s.importKind === 'type')
                        continue
                    if (MUTATIONS_SOURCE.test(source))
                        registryNames.add(s.local.name)
                    const imported = s.imported?.name ?? s.imported?.value
                    if (isKitSource(source) && imported === 'Form')
                        formNames.add(s.local.name)
                }
            },
            JSXOpeningElement: (node) => {
                const tag = jsxTagName(node)
                if (!tag || !formNames.has(tag)) return
                const attr = node.attributes.find(
                    (a) =>
                        a.type === 'JSXAttribute' && a.name?.name === 'mutation'
                )
                if (!attr) {
                    // A spread may carry it, but then the binding is not visible here.
                    return context.report({ node, messageId: 'missing' })
                }
                const expression =
                    attr.value?.type === 'JSXExpressionContainer'
                        ? unwrap(attr.value.expression)
                        : undefined
                const root = expression
                    ? rootIdentifierName(expression)
                    : undefined
                if (root === undefined || !registryNames.has(root)) {
                    context.report({
                        node: attr,
                        messageId: 'notRegistry',
                        data: {
                            name:
                                root ??
                                context.sourceCode?.getText?.(attr.value) ??
                                'this value',
                        },
                    })
                }
            },
        }
    },
}
