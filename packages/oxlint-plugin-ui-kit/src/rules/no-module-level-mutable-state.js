import {
    calleeName,
    isInsideFunction,
    isModuleVariable,
    rootIdentifierName,
    unwrap,
} from '../ast.js'

/**
 * Workers reuse an isolate across requests, so module-level state leaks
 * between requests (and between users). Flags:
 * - `let` / `var` at module scope;
 * - an empty `new Map()` / `Set` / `WeakMap` / `WeakSet` / `[]` / `{}` bound at
 *   module scope (a cache waiting to be filled);
 * - mutating a module-level binding from inside a function
 *   (`x.y = ...`, `x[k]++`, `delete x.y`, `x.push/set/add/delete/clear/...()`,
 *   `Object.assign(x, ...)`).
 * Filling a lookup table once at module load is allowed.
 * (After @foldkit/oxlint-plugin's `no-module-level-mutable-state`.)
 */
const COLLECTIONS = new Set(['Map', 'Set', 'WeakMap', 'WeakSet'])
const MUTATING_METHODS = new Set([
    'push',
    'pop',
    'shift',
    'unshift',
    'splice',
    'sort',
    'reverse',
    'fill',
    'copyWithin',
    'set',
    'add',
    'delete',
    'clear',
])

const isEmptyContainer = (init) => {
    const node = unwrap(init)
    if (!node) return undefined
    if (
        node.type === 'NewExpression' &&
        node.callee.type === 'Identifier' &&
        COLLECTIONS.has(node.callee.name)
    ) {
        const [first] = node.arguments
        const empty =
            node.arguments.length === 0 ||
            (first?.type === 'ArrayExpression' && first.elements.length === 0)
        return empty ? `new ${node.callee.name}()` : undefined
    }
    if (node.type === 'ArrayExpression' && node.elements.length === 0)
        return '[]'
    if (node.type === 'ObjectExpression' && node.properties.length === 0)
        return '{}'
    return undefined
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No module-level mutable state (`let`/`var`, empty caches, module objects mutated at runtime).',
        },
        messages: {
            let: 'Module-level `{{kind}}` is state shared by every request in the isolate. Keep state in a model, or create it per request / per page scope.',
            cache: 'Module-level empty `{{what}}` is a cache shared by every request in the isolate. Create it per request / per page scope.',
            mutation:
                'Mutating module-level `{{name}}` at runtime shares state across requests. Keep it in a model or a per-request scope.',
        },
        schema: [],
    },
    create(context) {
        const reportMutation = (node, target) => {
            if (!isInsideFunction(node)) return
            const name = rootIdentifierName(target)
            if (name === undefined || !isModuleVariable(context, node, name))
                return
            context.report({ node, messageId: 'mutation', data: { name } })
        }
        const isMember = (n) => unwrap(n)?.type === 'MemberExpression'
        return {
            Program: (program) => {
                for (const statement of program.body) {
                    const declaration =
                        statement.type === 'ExportNamedDeclaration' ||
                        statement.type === 'ExportDefaultDeclaration'
                            ? statement.declaration
                            : statement
                    if (
                        declaration?.type !== 'VariableDeclaration' ||
                        declaration.declare
                    )
                        continue
                    if (
                        declaration.kind === 'let' ||
                        declaration.kind === 'var'
                    ) {
                        context.report({
                            node: declaration,
                            messageId: 'let',
                            data: { kind: declaration.kind },
                        })
                        continue
                    }
                    for (const declarator of declaration.declarations) {
                        const what = isEmptyContainer(declarator.init)
                        if (what)
                            context.report({
                                node: declarator,
                                messageId: 'cache',
                                data: { what },
                            })
                    }
                }
            },
            AssignmentExpression: (node) => {
                if (isMember(node.left)) reportMutation(node, node.left)
            },
            UpdateExpression: (node) => {
                if (isMember(node.argument)) reportMutation(node, node.argument)
            },
            UnaryExpression: (node) => {
                if (node.operator === 'delete' && isMember(node.argument))
                    reportMutation(node, node.argument)
            },
            CallExpression: (node) => {
                const callee = unwrap(node.callee)
                if (callee?.type !== 'MemberExpression') return
                const method = calleeName(callee)
                if (
                    method === 'assign' &&
                    rootIdentifierName(callee.object) === 'Object' &&
                    node.arguments[0]
                ) {
                    return reportMutation(node, node.arguments[0])
                }
                if (method !== undefined && MUTATING_METHODS.has(method))
                    reportMutation(node, callee.object)
            },
        }
    },
}
