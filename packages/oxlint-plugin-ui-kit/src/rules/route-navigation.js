import { isRouteTable, propertyName } from './route-table-literal-paths.js'

import { unwrap } from '../ast.js'

/**
 * Page transitions and presence in the route table
 * (`packages/ui-kit/docs/ui-kit-page-transitions.md`, framework-rules "Page transitions" and
 * "Named sections"; owner decision "presence is opt-in per page"):
 *
 * - `speculate` and `presence` are literals; `navigation` is `"document"`
 *   or `{ client: "<section>" }` with a string literal (the kit reads them
 *   at build and in the browser; a computed value can't be checked);
 * - a section name is one of the app's declared set: the table's
 *   `satisfies RouteTable<"app" | "account">` type argument (a union of
 *   string literals, or a type alias of one declared in the same file). A
 *   table that names a section must declare the set;
 * - a section only on `render: "ssr"` routes: a prerendered page has a
 *   hash CSP, so it can't run the next page's inline scripts and the kit
 *   would fall back to full loads from it anyway;
 * - no `speculate: "prefetch" | "prerender"` on an `auth: "required"`
 *   route: a personal page is never fetched speculatively (the kit forces
 *   `none`; writing anything else misleads the reader).
 */
const SPECULATE = ['prefetch', 'prerender', 'none']

const findProp = (object, name) =>
    object.properties.find(
        (p) => p.type === 'Property' && propertyName(p) === name
    )

const literalOf = (prop) => {
    const value = prop && unwrap(prop.value)
    return value?.type === 'Literal' ? value.value : undefined
}

/** The `satisfies RouteTable<...>` (or `: RouteTable<...>`) type reference of a table, if any. */
const tableTypeOf = (table) => {
    let node = table
    let parent = node.parent
    while (
        parent &&
        (parent.type === 'TSAsExpression' ||
            parent.type === 'TSSatisfiesExpression')
    ) {
        if (
            parent.type === 'TSSatisfiesExpression' &&
            parent.typeAnnotation?.typeName?.name === 'RouteTable'
        ) {
            return parent.typeAnnotation
        }
        node = parent
        parent = node.parent
    }
    const annotation =
        parent?.type === 'VariableDeclarator'
            ? parent.id.typeAnnotation?.typeAnnotation
            : undefined
    return annotation?.typeName?.name === 'RouteTable' ? annotation : undefined
}

const programOf = (node) => {
    let current = node
    while (current.parent) current = current.parent
    return current
}

/** Type aliases declared in the file (top level, exported or not). */
const typeAliases = (program) => {
    const out = new Map()
    for (const statement of program.body ?? []) {
        const decl =
            statement.type === 'ExportNamedDeclaration'
                ? statement.declaration
                : statement
        if (decl?.type === 'TSTypeAliasDeclaration')
            out.set(decl.id.name, decl.typeAnnotation)
    }
    return out
}

/** String literals of a type (`"a" | "b"`, through same-file aliases); `undefined` if anything else is in it. */
const literalUnion = (type, aliases, seen = new Set()) => {
    if (!type) return undefined
    if (
        type.type === 'TSLiteralType' &&
        typeof type.literal?.value === 'string'
    )
        return [type.literal.value]
    if (type.type === 'TSUnionType') {
        const out = []
        for (const member of type.types) {
            const values = literalUnion(member, aliases, seen)
            if (!values) return undefined
            out.push(...values)
        }
        return out
    }
    if (
        type.type === 'TSTypeReference' &&
        type.typeName?.type === 'Identifier'
    ) {
        const name = type.typeName.name
        if (seen.has(name) || !aliases.has(name)) return undefined
        seen.add(name)
        return literalUnion(aliases.get(name), aliases, seen)
    }
    return undefined
}

/** The table's declared section names, or `undefined` when it declares none (or not as literals). */
const declaredSections = (table) => {
    const ref = tableTypeOf(table)
    const args = ref?.typeArguments ?? ref?.typeParameters
    const first = args?.params?.[0]
    if (!first) return undefined
    return literalUnion(first, typeAliases(programOf(table)))
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Route table: `navigation` is `"document"` or `{ client: "<section>" }` from the app\'s declared sections, only on SSR routes; `speculate` / `presence` are literals; no speculation on auth-only routes.',
        },
        messages: {
            notLiteral:
                'Route `{{route}}`: `{{key}}` must be a literal ({{allowed}}).',
            navigationShape:
                'Route `{{route}}`: `navigation` is `"document"` or `{ client: "<section>" }` with a string literal section name.',
            undeclaredSections:
                'Route `{{route}}` names a client section, but the table declares no sections. Write `as const satisfies RouteTable<"{{section}}" | ...>` (string literals, or a type alias of them in this file).',
            unknownSection:
                'Route `{{route}}`: section `"{{section}}"` is not one of the app\'s sections ({{allowed}}). Add it to the `RouteTable<...>` type argument or fix the name.',
            clientPrerender:
                'Route `{{route}}` is prerendered (hash CSP): it can\'t be in a client section (the next page\'s inline scripts can\'t run there). Use `render: "ssr"` or leave navigation as `"document"`.',
            speculateAuth:
                'Route `{{route}}` is `auth: "required"`: a personal page is never speculated (the kit forces `none`). Remove `speculate`.',
        },
        schema: [],
    },
    create(context) {
        return {
            ObjectExpression: (table) => {
                if (!isRouteTable(table)) return
                const sections = declaredSections(table)
                for (const route of table.properties) {
                    if (route.type !== 'Property') continue
                    const entry = unwrap(route.value)
                    if (entry?.type !== 'ObjectExpression') continue
                    const name = propertyName(route) ?? '?'
                    const speculateProp = findProp(entry, 'speculate')
                    if (
                        speculateProp &&
                        !SPECULATE.includes(literalOf(speculateProp))
                    ) {
                        context.report({
                            node: speculateProp,
                            messageId: 'notLiteral',
                            data: {
                                route: name,
                                key: 'speculate',
                                allowed: SPECULATE.map((v) => `"${v}"`).join(
                                    ' | '
                                ),
                            },
                        })
                    }
                    const presence = findProp(entry, 'presence')
                    if (presence && typeof literalOf(presence) !== 'boolean') {
                        context.report({
                            node: presence,
                            messageId: 'notLiteral',
                            data: {
                                route: name,
                                key: 'presence',
                                allowed: 'true | false',
                            },
                        })
                    }
                    const navigation = findProp(entry, 'navigation')
                    if (navigation) {
                        const value = unwrap(navigation.value)
                        if (
                            value?.type === 'Literal' &&
                            value.value === 'document'
                        ) {
                            // a full-load route
                        } else if (
                            value?.type === 'ObjectExpression' &&
                            value.properties.length === 1
                        ) {
                            const client = findProp(value, 'client')
                            const section = literalOf(client)
                            if (typeof section !== 'string' || section === '') {
                                context.report({
                                    node: client ?? value,
                                    messageId: 'navigationShape',
                                    data: { route: name },
                                })
                            } else if (!sections) {
                                context.report({
                                    node: client,
                                    messageId: 'undeclaredSections',
                                    data: { route: name, section },
                                })
                            } else if (!sections.includes(section)) {
                                context.report({
                                    node: client,
                                    messageId: 'unknownSection',
                                    data: {
                                        route: name,
                                        section,
                                        allowed: sections
                                            .map((s) => `"${s}"`)
                                            .join(' | '),
                                    },
                                })
                            } else if (
                                literalOf(findProp(entry, 'render')) ===
                                'prerender'
                            ) {
                                context.report({
                                    node: navigation,
                                    messageId: 'clientPrerender',
                                    data: { route: name },
                                })
                            }
                        } else {
                            context.report({
                                node: navigation,
                                messageId: 'navigationShape',
                                data: { route: name },
                            })
                        }
                    }
                    const how = literalOf(speculateProp)
                    if (
                        speculateProp &&
                        how !== 'none' &&
                        literalOf(findProp(entry, 'auth')) === 'required'
                    ) {
                        context.report({
                            node: speculateProp,
                            messageId: 'speculateAuth',
                            data: { route: name },
                        })
                    }
                }
            },
        }
    },
}
