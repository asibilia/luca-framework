import { ancestors } from '../ast.js'

/**
 * Model types use tagged unions, not absence: flags `| null`, `| undefined`
 * and optional `?:` members inside `type` / `interface` declarations of a
 * `.model.ts` file. Use `{ _tag: "None" } | { _tag: "Some"; value: T }`-style
 * unions (or a named state such as `Modal.Closed`). Function signatures and
 * locals are not checked.
 */
const inTypeDeclaration = (node) => {
    for (const a of ancestors(node)) {
        if (
            a.type === 'TSTypeAliasDeclaration' ||
            a.type === 'TSInterfaceDeclaration'
        )
            return true
        if (a.type === 'TSFunctionType' || a.type === 'TSMethodSignature')
            return false
    }
    return false
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No `null` / `undefined` unions or optional members in `.model.ts` types; use tagged unions.',
        },
        messages: {
            nullable:
                '`{{kind}}` in a model type. Model absence as a tagged union (`{ _tag: "None" } | { _tag: "Some"; ... }`) so every state is named.',
            optional:
                'Optional member `{{name}}?:` in a model type is a hidden `| undefined`. Use a tagged union or a required field.',
        },
        schema: [],
    },
    create(context) {
        const checkUnion = (node) => {
            if (!inTypeDeclaration(node)) return
            for (const member of node.types) {
                if (
                    member.type === 'TSNullKeyword' ||
                    member.type === 'TSUndefinedKeyword'
                ) {
                    context.report({
                        node: member,
                        messageId: 'nullable',
                        data: {
                            kind:
                                member.type === 'TSNullKeyword'
                                    ? 'null'
                                    : 'undefined',
                        },
                    })
                }
            }
        }
        const checkOptional = (node) => {
            if (!node.optional || !inTypeDeclaration(node)) return
            const name =
                node.key?.type === 'Identifier'
                    ? node.key.name
                    : context.sourceCode.getText(node.key)
            context.report({ node, messageId: 'optional', data: { name } })
        }
        return {
            TSUnionType: checkUnion,
            TSPropertySignature: checkOptional,
        }
    },
}
