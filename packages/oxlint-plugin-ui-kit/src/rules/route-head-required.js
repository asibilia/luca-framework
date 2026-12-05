import { isRouteTable, propertyName } from './route-table-literal-paths.js'

import { unwrap } from '../ast.js'

/**
 * Every public route declares its head (framework rules, "SEO and agents":
 * pages are SEO-optimized and readable by agents). In the route table
 * (`routes.ts`), a route that is not `auth: "required"` (the NotFound
 * route included) has a `head` with a non-empty `title` and `description`:
 *
 * - an object literal `head: { title, description, ... }`, or
 * - an arrow function returning one (`head: (route) => ({ title, ... })`,
 *   or a block body whose `return` statements all return one).
 *
 * A `head` the rule can't read (a variable, a call) is reported too: write
 * it inline so the table stays the one place a page's title lives. Empty
 * string literals count as missing. `auth: "required"` routes may omit
 * `head` (they get the site's defaults and are never indexed).
 */
const REQUIRED = ['title', 'description']

const findProp = (object, name) =>
    object.properties.find(
        (p) => p.type === 'Property' && propertyName(p) === name
    )

/** The object literals a `head` value produces, or `undefined` when it isn't statically readable. */
const headObjects = (value) => {
    const node = unwrap(value)
    if (node?.type === 'ObjectExpression') return [node]
    if (
        node?.type !== 'ArrowFunctionExpression' &&
        node?.type !== 'FunctionExpression'
    )
        return undefined
    const body = unwrap(node.body)
    if (body?.type === 'ObjectExpression') return [body]
    if (body?.type !== 'BlockStatement') return undefined
    const returns = []
    const visit = (stmt) => {
        if (!stmt || typeof stmt !== 'object') return
        if (stmt.type === 'ReturnStatement') {
            returns.push(unwrap(stmt.argument))
            return
        }
        if (stmt.type.includes('Function')) return
        for (const key of ['body', 'consequent', 'alternate', 'cases']) {
            const child = stmt[key]
            if (Array.isArray(child)) child.forEach(visit)
            else visit(child)
        }
    }
    body.body.forEach(visit)
    if (
        returns.length === 0 ||
        returns.some((r) => r?.type !== 'ObjectExpression')
    )
        return undefined
    return returns
}

const isEmptyString = (node) => {
    const value = unwrap(node)
    if (value?.type === 'Literal')
        return typeof value.value === 'string' && value.value.trim() === ''
    if (value?.type === 'TemplateLiteral') {
        return (
            value.expressions.length === 0 &&
            value.quasis.every((q) => (q.value.cooked ?? '').trim() === '')
        )
    }
    return false
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Every public route in the route table declares a head with a title and a description.',
        },
        messages: {
            missingHead:
                'Route `{{route}}` is public but has no `head`: add `head: { title, description }` (search results, link previews and agents read it).',
            unreadable:
                'Route `{{route}}`: write `head` inline as an object literal or an arrow function returning one, so the table is the one place its title lives.',
            missingField:
                'Route `{{route}}`: `head` needs a non-empty `{{field}}`.',
        },
        schema: [],
    },
    create(context) {
        return {
            ObjectExpression: (table) => {
                if (!isRouteTable(table)) return
                for (const route of table.properties) {
                    if (route.type !== 'Property') continue
                    const entry = unwrap(route.value)
                    if (entry?.type !== 'ObjectExpression') continue
                    const name = propertyName(route) ?? '?'
                    const auth = findProp(entry, 'auth')
                    const authValue = auth && unwrap(auth.value)
                    if (
                        authValue?.type === 'Literal' &&
                        authValue.value === 'required'
                    )
                        continue
                    const head = findProp(entry, 'head')
                    if (!head) {
                        context.report({
                            node: route.key,
                            messageId: 'missingHead',
                            data: { route: name },
                        })
                        continue
                    }
                    const objects = headObjects(head.value)
                    if (!objects) {
                        context.report({
                            node: head,
                            messageId: 'unreadable',
                            data: { route: name },
                        })
                        continue
                    }
                    for (const object of objects) {
                        if (
                            object.properties.some(
                                (p) => p.type === 'SpreadElement'
                            )
                        ) {
                            context.report({
                                node: object,
                                messageId: 'unreadable',
                                data: { route: name },
                            })
                            continue
                        }
                        for (const field of REQUIRED) {
                            const prop = findProp(object, field)
                            if (!prop || isEmptyString(prop.value)) {
                                context.report({
                                    node: prop ?? object,
                                    messageId: 'missingField',
                                    data: { route: name, field },
                                })
                            }
                        }
                    }
                }
            },
        }
    },
}
