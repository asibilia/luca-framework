import { unwrap } from '../ast.js'

/**
 * Route table hygiene (framework rules, "Owner decisions": URL params are
 * typed and decoded by the route table). In the route table, every
 * route's `path` is a plain string literal (or `null` for the NotFound
 * route), so the Worker, the prerender script, the lint rule
 * `no-hardcoded-route-strings` and the kit's matcher all read the same
 * shape:
 *
 * - starts with `/`, no trailing `/` (except the root `/`);
 * - each segment is static (`[A-Za-z0-9._~-]+`) or a param `:name`
 *   (`:[A-Za-z][A-Za-z0-9]*`); no wildcards, regexes, `?`, `#` or `//`;
 * - param names are unique within a path; no two routes share a path
 *   shape (`/a/:x` and `/a/:y` collide).
 *
 * The table is the object literal of an exported `routes` const, or any
 * object literal with `satisfies RouteTable` / `: RouteTable`. Search
 * params are declared next to the path (not inside it).
 */
const STATIC = /^[A-Za-z0-9._~-]+$/
const PARAM = /^:[A-Za-z][A-Za-z0-9]*$/

/** Problem with a path string, or undefined when it is well-formed. */
export const pathProblem = (path) => {
    if (!path.startsWith('/')) return 'must start with `/`'
    if (path === '/') return undefined
    if (path.endsWith('/')) return 'has a trailing `/`'
    const seen = new Set()
    for (const segment of path.slice(1).split('/')) {
        if (segment === '') return 'has an empty segment (`//`)'
        if (PARAM.test(segment)) {
            if (seen.has(segment)) return `repeats the param \`${segment}\``
            seen.add(segment)
            continue
        }
        if (!STATIC.test(segment))
            return `has the segment \`${segment}\` (only static segments and \`:param\`)`
    }
    return undefined
}

export const isRouteTable = (object) => {
    let node = object
    let parent = node.parent
    while (
        parent &&
        (parent.type === 'TSAsExpression' ||
            parent.type === 'TSSatisfiesExpression')
    ) {
        const annotation = parent.typeAnnotation
        if (
            parent.type === 'TSSatisfiesExpression' &&
            annotation?.typeName?.name === 'RouteTable'
        )
            return true
        node = parent
        parent = node.parent
    }
    if (parent?.type !== 'VariableDeclarator' || parent.init !== node)
        return false
    if (
        parent.id.typeAnnotation?.typeAnnotation?.typeName?.name ===
        'RouteTable'
    )
        return true
    return parent.id.type === 'Identifier' && parent.id.name === 'routes'
}

export const propertyName = (p) =>
    p.key.type === 'Identifier' ? p.key.name : p.key.value

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Route table paths are string literals made of static segments and `:param` segments, unique per shape.',
        },
        messages: {
            notLiteral:
                'Route `{{route}}`: `path` must be a string literal (or `null` for NotFound), so every reader of the table sees the same paths.',
            malformed: 'Route `{{route}}`: path `{{path}}` {{problem}}.',
            duplicate:
                'Route `{{route}}`: path `{{path}}` has the same shape as route `{{other}}`.',
        },
        schema: [],
    },
    create(context) {
        return {
            ObjectExpression: (table) => {
                if (!isRouteTable(table)) return
                const shapes = new Map()
                for (const route of table.properties) {
                    if (route.type !== 'Property') continue
                    const value = unwrap(route.value)
                    if (value?.type !== 'ObjectExpression') continue
                    const name = propertyName(route) ?? '?'
                    const pathProp = value.properties.find(
                        (p) =>
                            p.type === 'Property' && propertyName(p) === 'path'
                    )
                    if (!pathProp) continue
                    const pathValue = unwrap(pathProp.value)
                    if (
                        pathValue?.type === 'Literal' &&
                        pathValue.value === null
                    )
                        continue
                    if (
                        pathValue?.type !== 'Literal' ||
                        typeof pathValue.value !== 'string'
                    ) {
                        context.report({
                            node: pathProp,
                            messageId: 'notLiteral',
                            data: { route: name },
                        })
                        continue
                    }
                    const path = pathValue.value
                    const problem = pathProblem(path)
                    if (problem) {
                        context.report({
                            node: pathValue,
                            messageId: 'malformed',
                            data: { route: name, path, problem },
                        })
                        continue
                    }
                    const shape = path.replace(/:[A-Za-z][A-Za-z0-9]*/g, ':')
                    const other = shapes.get(shape)
                    if (other)
                        context.report({
                            node: pathValue,
                            messageId: 'duplicate',
                            data: { route: name, path, other },
                        })
                    else shapes.set(shape, name)
                }
            },
        }
    },
}
