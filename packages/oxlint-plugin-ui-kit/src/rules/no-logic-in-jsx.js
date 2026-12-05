import { unwrap } from '../ast.js'

/**
 * Dumb views. Bans decisions ANYWHERE in a view file (the rule is enabled on
 * app `*.tsx`): inside JSX, in component bodies (`const label = props.n > 3
 * ? "a" : "b"`), in local accessors (`const label = () => (x ? "a" : "b")`)
 * and in module-level helpers. Decisions live in `.model.ts` selectors or
 * `<Match>`.
 *
 * Banned: `?:`, `&&`, `||`, `??`, `===`, `!==`, `==`, `!=`, `<`, `>`, `<=`,
 * `>=`, `instanceof`, `in`, `!`, `typeof`, optional chaining `?.`,
 * `matchTag(...)`, and, inside JSX only, block-bodied arrows and `function`
 * expressions. A template literal is checked through its expressions
 * (`${a > b ? "x" : "y"}` reports the `>` and the `?:`).
 *
 * Type positions are not expressions (`T extends U ? X : Y`, `typeof x` in
 * a type, `keyof`, mapped `in`), so they are not reported. Arithmetic and
 * string `+` stay allowed: they compute, they do not decide.
 *
 * Statement-level shape of component bodies (no `if`, no `let`, only kit
 * hooks, tuples, aliases and accessors) is `component-body-bindings-only`.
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
const LOGICALS = new Set(['&&', '||', '??'])
const UNARIES = new Set(['!', 'typeof'])

const isMatchTagCallee = (callee) => {
    const target = unwrap(callee)
    if (target?.type === 'Identifier') return target.name === 'matchTag'
    return (
        target?.type === 'MemberExpression' &&
        !target.computed &&
        target.property.type === 'Identifier' &&
        target.property.name === 'matchTag'
    )
}

/** Inside `attr={...}` / `{...}` children (block-bodied functions are only banned there). */
const inJsx = (node) => {
    for (let a = node.parent; a; a = a.parent) {
        if (a.type === 'JSXExpressionContainer') return true
    }
    return false
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Views make no decisions: no ?:, &&, ||, ??, comparisons (incl. < > <= >= instanceof in), !, typeof, ?., matchTag() anywhere in a view file; no block-bodied arrows or function expressions inside JSX.',
        },
        messages: {
            banned: '{{what}} in a view is a decision. Move it to a `.model.ts` selector, or branch with <Match on={...}>.',
            body: '{{what}} inside JSX. Use a single-expression arrow (`(s) => <Comp s={s} />`, `() => send(Msg)`); put logic in the model.',
        },
        schema: [],
    },
    create(context) {
        const report = (node, messageId, what) =>
            context.report({ node, messageId, data: { what } })
        return {
            ConditionalExpression: (node) =>
                report(node, 'banned', 'Conditional `?:`'),
            LogicalExpression: (node) => {
                if (LOGICALS.has(node.operator))
                    report(node, 'banned', `Logical \`${node.operator}\``)
            },
            BinaryExpression: (node) => {
                if (COMPARISONS.has(node.operator))
                    report(node, 'banned', `Comparison \`${node.operator}\``)
            },
            UnaryExpression: (node) => {
                if (UNARIES.has(node.operator))
                    report(node, 'banned', `\`${node.operator}\``)
            },
            ChainExpression: (node) =>
                report(node, 'banned', 'Optional chaining `?.`'),
            CallExpression: (node) => {
                if (isMatchTagCallee(node.callee))
                    report(node, 'banned', '`matchTag(...)` call')
            },
            ArrowFunctionExpression: (node) => {
                if (node.body.type === 'BlockStatement' && inJsx(node))
                    report(node, 'body', 'Block-bodied arrow `=> { }`')
            },
            FunctionExpression: (node) => {
                if (inJsx(node)) report(node, 'body', '`function` expression')
            },
        }
    },
}
