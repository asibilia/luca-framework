import { memberPropertyName, moduleSource, unwrap } from '../ast.js'

/**
 * Wire and database keys are `snake_case` (directory-structure.md, section
 * 6): the browser reads JSON as-is, typed by `Schema.Type`, so there is no
 * camelCase transform anywhere. Checked: the field keys of Effect Schema
 * constructors (Effect 4.2 names):
 *
 * - `Schema.Struct({ ... })` and `Schema.TaggedStruct("Tag", { ... })`;
 * - `Schema.Class<X>("X")({ ... })`, `Schema.TaggedClass<X>()("X", { ... })`
 *   and `Schema.TaggedError<X>()("X", { ... })` (the fields object of the
 *   outermost call of the curried chain);
 * - each case's fields in `Schema.TaggedUnion({ Case: { ... } })` (the
 *   case names are tags, not keys).
 *
 * The pattern is `^(_tag|[a-z][a-z0-9]*(_[a-z0-9]+)*)$`. `Schema` is the
 * namespace imported from `effect` (`import { Schema } from "effect"`, any
 * local name) or `effect/Schema` (`import * as S`, or the constructors by
 * name). Computed keys and spreads are skipped. The preset turns it on in
 * `src/schemas/`.
 */
const SNAKE = /^(?:_tag|[a-z][a-z0-9]*(?:_[a-z0-9]+)*)$/
const FIELD_CONSTRUCTORS = new Set([
    'Struct',
    'TaggedStruct',
    'Class',
    'TaggedClass',
    'TaggedError',
])

const keyName = (p) => {
    if (p.type !== 'Property' || p.computed) return undefined
    if (p.key.type === 'Identifier') return p.key.name
    return typeof p.key.value === 'string' ? p.key.value : undefined
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Field keys of `Schema.Struct`, `TaggedStruct`, `Class`, `TaggedClass`, `TaggedError` (and `TaggedUnion` cases) are `snake_case` (or `_tag`).',
        },
        messages: {
            key: '`{{key}}` is a wire / database key, so it is `snake_case` (`{{suggestion}}`). The browser reads the JSON as-is: no camelCase transform.',
        },
        schema: [],
    },
    create(context) {
        /** Local names of the `Schema` namespace. */
        const namespaces = new Set()
        /** Local name -> constructor name, for constructors imported by name. */
        const direct = new Map()

        const constructorOf = (call) => {
            let head = unwrap(call.callee)
            while (head?.type === 'CallExpression') head = unwrap(head.callee)
            if (head?.type === 'Identifier') return direct.get(head.name)
            const object = unwrap(head?.object)
            if (object?.type !== 'Identifier' || !namespaces.has(object.name)) {
                return undefined
            }
            return memberPropertyName(head)
        }

        const checkFields = (object) => {
            for (const p of object.properties) {
                const key = keyName(p)
                if (key === undefined || SNAKE.test(key)) continue
                const suggestion = key
                    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
                    .replace(/[-\s]+/g, '_')
                    .toLowerCase()
                context.report({
                    node: p.key,
                    messageId: 'key',
                    data: { key, suggestion },
                })
            }
        }

        return {
            ImportDeclaration: (node) => {
                const source = moduleSource(node)
                for (const s of node.specifiers ?? []) {
                    const imported = s.imported?.name ?? s.imported?.value
                    if (source === 'effect' && imported === 'Schema') {
                        namespaces.add(s.local.name)
                    }
                    if (source !== 'effect/Schema') continue
                    if (s.type === 'ImportNamespaceSpecifier') {
                        namespaces.add(s.local.name)
                    } else if (s.type === 'ImportSpecifier') {
                        direct.set(s.local.name, imported)
                    }
                }
            },
            CallExpression: (node) => {
                // Only the outermost call of a curried chain holds the fields.
                if (
                    node.parent?.type === 'CallExpression' &&
                    unwrap(node.parent.callee) === node
                ) {
                    return
                }
                const name = constructorOf(node)
                if (name === 'TaggedUnion') {
                    const cases = unwrap(node.arguments[0])
                    if (cases?.type !== 'ObjectExpression') return
                    for (const p of cases.properties) {
                        const fields = p.type === 'Property' && unwrap(p.value)
                        if (fields?.type === 'ObjectExpression') {
                            checkFields(fields)
                        }
                    }
                    return
                }
                if (!FIELD_CONSTRUCTORS.has(name)) return
                const fields = node.arguments
                    .map(unwrap)
                    .find((a) => a?.type === 'ObjectExpression')
                if (fields) checkFields(fields)
            },
        }
    },
}
