import { isKitSource } from '../app-layout.js'
import {
    isComponent,
    isInsideJsxContainer,
    isModelSource,
    moduleSource,
    rootIdentifierName,
    unwrap,
} from '../ast.js'

/**
 * Dumb views, statement level. A component body only wires the view to its
 * model; it computes nothing. Each statement of a component's block body
 * must be one of:
 * - `return ...` (the JSX);
 * - `const [x, send] = hook(...)`: a tuple from a kit hook (`createModel`)
 *   or a `.model.ts` function;
 * - `const x = hook(...)`: a call whose callee is imported from the kit (`@alecsibilia/ui-kit/*`)
 *   (`createServerValue`, `createRoutePages`) or from a `.model.ts` file;
 * - `const x = y` / `const x = props.a.b`: a plain alias (identifier or
 *   static member path);
 * - `const x = () => expr`: a no-parameter, expression-bodied accessor
 *   (its calls are checked by `jsx-calls-send-or-selector` where it is
 *   called in JSX; its operators by `no-logic-in-jsx`);
 * - `hook(...);`: a bare call to a kit import (lifecycle hooks);
 * - a `type` / `interface` declaration.
 *
 * Anything else (`if`, loops, `let`, `switch`, `try`, nested `function`
 * declarations, object/array literals, arithmetic, calls to local helpers)
 * is reported: move it to a `.model.ts` selector.
 *
 * Components are found the way the other view rules find them (PascalCase
 * functions or functions returning JSX), outside JSX containers.
 */

const isStaticAlias = (node) => {
    const target = unwrap(node)
    if (target?.type === 'Identifier') return true
    if (target?.type !== 'MemberExpression') return false
    if (target.computed && target.property.type !== 'Literal') return false
    return isStaticAlias(target.object)
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Component bodies only bind: kit hook calls, `const [x, send] = ...` tuples, `.model.ts` selector calls, plain aliases and no-arg accessors, then `return` the JSX.',
        },
        messages: {
            statement:
                '{{what}} in a component body. Components only bind (kit hooks, `const [state, send] = createModel(...)`, `.model.ts` selectors, aliases, `() => expr` accessors) and return JSX; move this into the model.',
        },
        schema: [],
    },
    create(context) {
        let hookNames = new Set()
        const isHookCall = (node) => {
            const call = unwrap(node)
            if (call?.type !== 'CallExpression') return false
            const root = rootIdentifierName(call.callee)
            return root !== undefined && hookNames.has(root)
        }
        const declaratorProblem = (d) => {
            const init = unwrap(d.init)
            if (!init) return 'A declaration without a value'
            if (d.id.type === 'ArrayPattern')
                return isHookCall(init)
                    ? undefined
                    : 'A tuple not from a kit hook or `.model.ts` function'
            if (d.id.type !== 'Identifier') return 'A destructuring declaration'
            if (isHookCall(init) || isStaticAlias(init)) return undefined
            if (
                init.type === 'ArrowFunctionExpression' &&
                init.params.length === 0 &&
                init.body.type !== 'BlockStatement'
            ) {
                return undefined
            }
            return 'A computed value'
        }
        const statementProblem = (s) => {
            switch (s.type) {
                case 'ReturnStatement':
                case 'TSTypeAliasDeclaration':
                case 'TSInterfaceDeclaration':
                case 'EmptyStatement':
                    return undefined
                case 'ExpressionStatement':
                    return isHookCall(s.expression)
                        ? undefined
                        : 'A statement that is not a kit hook call'
                case 'VariableDeclaration': {
                    if (s.kind !== 'const') return `\`${s.kind}\``
                    for (const d of s.declarations) {
                        const problem = declaratorProblem(d)
                        if (problem) return problem
                    }
                    return undefined
                }
                case 'FunctionDeclaration':
                    return 'A nested `function`'
                default:
                    return `\`${s.type.replace(/Statement$/, '').replace(/Declaration$/, '')}\``
            }
        }
        const check = (fn) => {
            if (
                fn.body?.type !== 'BlockStatement' ||
                !isComponent(fn) ||
                isInsideJsxContainer(fn)
            )
                return
            for (const s of fn.body.body) {
                const what = statementProblem(s)
                if (what)
                    context.report({
                        node: s,
                        messageId: 'statement',
                        data: { what },
                    })
            }
        }
        return {
            Program: (program) => {
                hookNames = new Set()
                for (const statement of program.body) {
                    if (
                        statement.type !== 'ImportDeclaration' ||
                        statement.importKind === 'type'
                    )
                        continue
                    const source = moduleSource(statement)
                    if (!isKitSource(source) && !isModelSource(source)) continue
                    for (const s of statement.specifiers ?? []) {
                        if (
                            s.type === 'ImportSpecifier' &&
                            s.importKind === 'type'
                        )
                            continue
                        hookNames.add(s.local.name)
                    }
                }
            },
            FunctionDeclaration: check,
            FunctionExpression: check,
            ArrowFunctionExpression: check,
        }
    },
}
