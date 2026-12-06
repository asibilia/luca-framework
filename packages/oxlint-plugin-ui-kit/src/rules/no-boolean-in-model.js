import { ancestors, forEachChild, isFunction, unwrap } from '../ast.js'

/**
 * Model state uses strict tagged unions / `as const` enums, not booleans
 * (`Modal.Closed | Modal.Open`, `SaveState`): a boolean hides which state
 * the UI is in and invites impossible combinations. Flags, inside `type` /
 * `interface` declarations of a `.model.ts` file:
 * - `boolean`, `true` and `false` types;
 * - inferred booleans: `typeof x` (also inside `ReturnType<typeof f>`) where
 *   `x` is a const / function of the same file whose value (or returned
 *   value) has an object property set to `true` / `false`, `!e`, or a
 *   comparison (`type Model = typeof init` with `init = { open: false }`).
 *
 * Function signatures (selectors returning `boolean`, parameters) and locals
 * are not checked: a selector may answer a yes/no question for a kit prop
 * such as `disabled`.
 *
 * Limits: no type checker, so a boolean inferred across files
 * (`typeof importedInit`), through a helper's return type, or from a model
 * that has no type declaration at all (`createModel({ init: () => ({ open:
 * false }) })` with the type left to inference) is not seen.
 */
const COMPARISONS = new Set([
    '===',
    '!==',
    '==',
    '!=',
    '<',
    '>',
    '<=',
    '>=',
    'instanceof',
    'in',
])

const inTypeDeclaration = (node) => {
    for (const a of ancestors(node)) {
        if (
            a.type === 'TSTypeAliasDeclaration' ||
            a.type === 'TSInterfaceDeclaration'
        )
            return true
        if (
            a.type === 'TSFunctionType' ||
            a.type === 'TSMethodSignature' ||
            a.type === 'TSConstructorType'
        )
            return false
    }
    return false
}

const isBooleanValue = (node) => {
    const value = unwrap(node)
    if (!value) return false
    if (value.type === 'Literal' && typeof value.value === 'boolean')
        return true
    if (value.type === 'UnaryExpression' && value.operator === '!') return true
    return value.type === 'BinaryExpression' && COMPARISONS.has(value.operator)
}

/** First object property in `root` whose value is boolean (nested functions' returns included). */
const findBooleanProperty = (root) => {
    let found
    const walk = (n) => {
        if (found || !n || typeof n.type !== 'string') return
        if (n.type === 'Property' && !n.computed && isBooleanValue(n.value)) {
            found = n
            return
        }
        forEachChild(n, walk)
    }
    walk(root)
    return found
}

/** Module-level `const name = ...` initializer or `function name` node. */
const moduleValue = (program, name) => {
    for (const statement of program.body) {
        const decl =
            statement.type === 'ExportNamedDeclaration'
                ? statement.declaration
                : statement
        if (!decl) continue
        if (decl.type === 'FunctionDeclaration' && decl.id?.name === name)
            return decl
        if (decl.type !== 'VariableDeclaration') continue
        for (const d of decl.declarations) {
            if (d.id.type === 'Identifier' && d.id.name === name && d.init)
                return d.init
        }
    }
    return undefined
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No `boolean` (or `true`/`false`, or a `typeof` of a value holding booleans) in `.model.ts` type declarations; use tagged unions or `as const` enums.',
        },
        messages: {
            boolean:
                '`{{kind}}` in a model type. Name the states instead: a tagged union (`{ _tag: "Open" } | { _tag: "Closed" }`) or an `as const` enum (`SaveState.Idle`).',
            inferred:
                '`typeof {{name}}` infers a boolean from `{{property}}`. Name the states instead: a tagged union or an `as const` enum.',
        },
        schema: [],
    },
    create(context) {
        let program
        const report = (node, kind) => {
            if (inTypeDeclaration(node))
                context.report({ node, messageId: 'boolean', data: { kind } })
        }
        return {
            Program: (node) => {
                program = node
            },
            TSBooleanKeyword: (node) => report(node, 'boolean'),
            TSLiteralType: (node) => {
                if (typeof node.literal?.value === 'boolean')
                    report(node, String(node.literal.value))
            },
            TSTypeQuery: (node) => {
                if (
                    !inTypeDeclaration(node) ||
                    node.exprName?.type !== 'Identifier'
                )
                    return
                const name = node.exprName.name
                const value = moduleValue(program, name)
                if (!value) return
                const property = findBooleanProperty(
                    isFunction(value) ? value.body : value
                )
                if (!property) return
                const key =
                    property.key.type === 'Identifier'
                        ? property.key.name
                        : String(property.key.value)
                context.report({
                    node,
                    messageId: 'inferred',
                    data: { name, property: key },
                })
            },
        }
    },
}
