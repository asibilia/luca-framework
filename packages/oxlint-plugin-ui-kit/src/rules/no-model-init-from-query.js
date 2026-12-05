import {
    ancestors,
    calleeName,
    forEachChild,
    isFunction,
    jsxTagName,
    unwrap,
} from '../ast.js'

/**
 * HEURISTIC. No seeding a model from a query value (framework rules, "Owner
 * decisions": `<Query>` is the only read path; models get server data only
 * as Messages, `listen` outcomes and mutation results, and hold only local
 * drafts and UI state).
 *
 * In a view file, a `createModel({ init })` is reported when `init`
 * references:
 * 1. a parameter of an enclosing `<Query ok={(value, meta) => ...}>`
 *    callback, or a local variable derived from one (declared inside that
 *    callback, transitively); or
 * 2. `props.<name>` inside a component defined in the same file that is
 *    rendered from a `<Query ok>` callback with `<name>={...}` bound to the
 *    query value (or a value derived from it).
 *
 * Limits: the rule sees one file. A component imported from another file
 * and rendered from `ok` with the query value as a prop is not followed;
 * neither is a value passed through context, a store, or a non-`ok`
 * callback. Shadowed names are not resolved (a same-named local counts as
 * tainted). Reading the value in JSX, in selectors, or passing it on as a
 * prop is fine; only `init` is checked.
 */

/** Identifier names bound by a parameter pattern. */
const patternNames = (pattern, out = []) => {
    if (!pattern) return out
    switch (pattern.type) {
        case 'Identifier':
            out.push(pattern.name)
            break
        case 'AssignmentPattern':
            patternNames(pattern.left, out)
            break
        case 'RestElement':
            patternNames(pattern.argument, out)
            break
        case 'ArrayPattern':
            for (const el of pattern.elements) patternNames(el, out)
            break
        case 'ObjectPattern':
            for (const p of pattern.properties)
                patternNames(p.type === 'RestElement' ? p : p.value, out)
            break
        case 'TSParameterProperty':
            patternNames(pattern.parameter, out)
            break
        default:
            break
    }
    return out
}

/** Identifier names read in `node` (skips non-computed member properties and object keys). */
const referencedNames = (node, out = new Set()) => {
    const walk = (n, parent, key) => {
        if (!n || typeof n.type !== 'string') return
        if (n.type === 'Identifier') {
            const isProp =
                parent?.type === 'MemberExpression' &&
                key === 'property' &&
                !parent.computed
            const isKey =
                parent?.type === 'Property' && key === 'key' && !parent.computed
            if (!isProp && !isKey) out.add(n.name)
            return
        }
        for (const k of Object.keys(n)) {
            if (k === 'parent' || k === 'loc' || k === 'range') continue
            const v = n[k]
            if (Array.isArray(v)) v.forEach((item) => walk(item, n, k))
            else if (v && typeof v.type === 'string') walk(v, n, k)
        }
    }
    walk(node, undefined, undefined)
    return out
}

/** `props.<name>` member reads in `node`. */
const propsReads = (node, propsName, out = new Set()) => {
    const walk = (n) => {
        if (!n || typeof n.type !== 'string') return
        if (
            n.type === 'MemberExpression' &&
            !n.computed &&
            unwrap(n.object)?.type === 'Identifier' &&
            unwrap(n.object).name === propsName &&
            n.property.type === 'Identifier'
        ) {
            out.add(n.property.name)
        }
        forEachChild(n, walk)
    }
    walk(node)
    return out
}

/** Is `fn` the expression of `<Query ok={fn}>`? */
const isQueryOkCallback = (fn) => {
    const container = fn.parent
    if (container?.type !== 'JSXExpressionContainer') return false
    const attr = container.parent
    if (attr?.type !== 'JSXAttribute' || attr.name?.name !== 'ok') return false
    return jsxTagName(attr.parent) === 'Query'
}

/**
 * Names tainted inside an `ok` callback: its parameters, plus every local
 * `const` / `let` in its body whose initializer reads a tainted name.
 */
const taintedIn = (okFn) => {
    const tainted = new Set(okFn.params.flatMap((p) => patternNames(p)))
    const declarators = []
    const walk = (n) => {
        if (!n || typeof n.type !== 'string') return
        if (n.type === 'VariableDeclarator' && n.init) declarators.push(n)
        forEachChild(n, walk)
    }
    walk(okFn.body)
    let changed = true
    while (changed) {
        changed = false
        for (const d of declarators) {
            const reads = referencedNames(d.init)
            if (![...reads].some((r) => tainted.has(r))) continue
            for (const name of patternNames(d.id)) {
                if (!tainted.has(name)) {
                    tainted.add(name)
                    changed = true
                }
            }
        }
    }
    return tainted
}

/** The `init` property of a `createModel({...})` call, if any. */
const initProperty = (call) => {
    const arg = unwrap(call.arguments?.[0])
    if (arg?.type !== 'ObjectExpression') return undefined
    return arg.properties.find(
        (p) =>
            p.type === 'Property' &&
            !p.computed &&
            (p.key.name ?? p.key.value) === 'init'
    )
}

/** The component function enclosing `node` and its props parameter name. */
const enclosingComponent = (node) => {
    for (const a of ancestors(node)) {
        if (!isFunction(a)) continue
        let name
        if (a.type === 'FunctionDeclaration') name = a.id?.name
        else if (
            a.parent?.type === 'VariableDeclarator' &&
            a.parent.id.type === 'Identifier'
        )
            name = a.parent.id.name
        if (name && /^[A-Z]/.test(name)) {
            const first = a.params[0]
            const target =
                first?.type === 'AssignmentPattern' ? first.left : first
            return {
                name,
                propsName:
                    target?.type === 'Identifier' ? target.name : undefined,
            }
        }
    }
    return undefined
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '(Heuristic) `createModel({ init })` may not read a `<Query ok>` value (or a component prop fed from one): models get server data only as Messages.',
        },
        messages: {
            okValue:
                '`init` reads `{{name}}`, a `<Query>` value. Models never copy query data at init: read it in the view, or turn the outcome into a Message with `listen` in the `.model.ts` file.',
            okProp: '`init` reads `props.{{name}}`, which `<{{component}}>` gets from a `<Query>` value. Models never copy query data at init: read the prop in the view, or deliver it as a Message with `listen`.',
        },
        schema: [],
    },
    create(context) {
        /** component name -> Set of prop names fed from a query value */
        const fedProps = new Map()
        /** createModel calls inside components, checked at the end. */
        const pending = []
        return {
            CallExpression: (node) => {
                if (calleeName(node.callee) !== 'createModel') return
                const init = initProperty(node)
                if (!init) return
                const okFns = [...ancestors(node)].filter(
                    (a) => isFunction(a) && isQueryOkCallback(a)
                )
                const tainted = new Set(
                    okFns.flatMap((fn) => [...taintedIn(fn)])
                )
                for (const name of referencedNames(init.value)) {
                    if (tainted.has(name)) {
                        context.report({
                            node: init,
                            messageId: 'okValue',
                            data: { name },
                        })
                        return
                    }
                }
                const component = enclosingComponent(node)
                if (component?.propsName) pending.push({ init, component })
            },
            JSXOpeningElement: (node) => {
                const tag = jsxTagName(node)
                if (!tag || !/^[A-Z]/.test(tag) || tag === 'Query') return
                const okFns = [...ancestors(node)].filter(
                    (a) => isFunction(a) && isQueryOkCallback(a)
                )
                if (okFns.length === 0) return
                const tainted = new Set(
                    okFns.flatMap((fn) => [...taintedIn(fn)])
                )
                for (const attr of node.attributes) {
                    if (attr.type === 'JSXSpreadAttribute') {
                        if (
                            [...referencedNames(attr.argument)].some((r) =>
                                tainted.has(r)
                            )
                        ) {
                            // Spread of the value: every prop may come from it.
                            if (!fedProps.has(tag)) fedProps.set(tag, new Set())
                            fedProps.get(tag).add('*')
                        }
                        continue
                    }
                    if (attr.value?.type !== 'JSXExpressionContainer') continue
                    if (
                        ![...referencedNames(attr.value.expression)].some((r) =>
                            tainted.has(r)
                        )
                    )
                        continue
                    if (!fedProps.has(tag)) fedProps.set(tag, new Set())
                    fedProps.get(tag).add(attr.name.name)
                }
            },
            'Program:exit': () => {
                for (const { init, component } of pending) {
                    const fed = fedProps.get(component.name)
                    if (!fed) continue
                    for (const prop of propsReads(
                        init.value,
                        component.propsName
                    )) {
                        if (fed.has(prop) || fed.has('*')) {
                            context.report({
                                node: init,
                                messageId: 'okProp',
                                data: { name: prop, component: component.name },
                            })
                            break
                        }
                    }
                }
            },
        }
    },
}
