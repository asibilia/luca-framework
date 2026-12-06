import { calleeName, isFunction, unwrap } from '../ast.js'

/**
 * Live rooms (framework-rules.md, "Multiplayer"): permissions are a
 * framework hook, not a fixed policy. Every room type the app wires up
 * supplies `authorize(user, room, action)`. The kit API
 * (`@alecsibilia/ui-kit/live/server`): `createLiveRooms({ decl: LIVE_ROOMS,
 * hooks: { resolveUser, types: { page: { authorize, key }, plan: {
 * authorize, docs } } } })`.
 * Checked: the hooks of a room factory call (its `hooks` property, or its
 * options object when it has none; option `factories`;
 * default `createLiveRooms`, plus `createRoomObject` / `defineRoom` /
 * `defineLiveRoom` for single-room helpers), and any object literal typed
 * as the hooks (option `hookTypes`; default `LiveRoomsHooks`: `const hooks:
 * LiveRoomsHooks<...> = {...}` or `{...} satisfies LiveRoomsHooks<...>`),
 * which is how an app keeps its policy in a server module. Reported:
 *
 * - a room type entry under `types: { ... }` (or, without `types`, the
 *   options object itself) with no `authorize`;
 * - an `authorize` that is just `true` on a room type that wires `docs`
 *   hooks: every visitor could edit its documents. (A constant `true` on a
 *   presence-only room is a legitimate public policy and is allowed.)
 *
 * Limit: entries the rule cannot see (a variable, a spread, a computed key)
 * are skipped; the kit's types still require `authorize` there.
 */
const DEFAULT_FACTORIES = [
    'createLiveRooms',
    'createRoomObject',
    'defineRoom',
    'defineLiveRoom',
]
const DEFAULT_HOOK_TYPES = ['LiveRoomsHooks']

const typeRefName = (annotation) => {
    const type =
        annotation?.type === 'TSTypeAnnotation'
            ? annotation.typeAnnotation
            : annotation
    if (type?.type !== 'TSTypeReference') return undefined
    const name = type.typeName
    if (name?.type === 'Identifier') return name.name
    if (name?.type === 'TSQualifiedName') return name.right?.name
    return undefined
}

const propertyName = (p) => {
    if (p.type !== 'Property' || p.computed) return undefined
    return p.key.type === 'Identifier'
        ? p.key.name
        : typeof p.key.value === 'string'
          ? p.key.value
          : undefined
}

const findProperty = (object, name) =>
    object.properties.find((p) => propertyName(p) === name)

const returnsLiteralTrue = (fn) => {
    if (!isFunction(fn)) return false
    const body = unwrap(fn.body)
    if (body?.type === 'Literal') return body.value === true
    if (body?.type !== 'BlockStatement' || body.body.length !== 1) return false
    const only = body.body[0]
    return (
        only.type === 'ReturnStatement' &&
        unwrap(only.argument)?.type === 'Literal' &&
        unwrap(only.argument).value === true
    )
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                "Every live room type supplies the app's `authorize(user, room, action)`; an always-true `authorize` may not guard editable docs.",
        },
        messages: {
            missing:
                "Room type `{{type}}` has no `authorize`. Every room takes the app's `authorize(user, room, action)` (permissions are a framework hook, not a default).",
            allowAll:
                '`authorize` on room type `{{type}}` always returns `true` but the room has editable `docs`: every visitor could edit them. Decide from the user, room and action (e.g. owner + invited members).',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    factories: { type: 'array', items: { type: 'string' } },
                    hookTypes: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const factories = new Set(
            context.options?.[0]?.factories ?? DEFAULT_FACTORIES
        )
        const hookTypes = new Set(
            context.options?.[0]?.hookTypes ?? DEFAULT_HOOK_TYPES
        )
        const checkType = (entry, type, reportNode) => {
            if (entry.properties.some((p) => p.type === 'SpreadElement')) return
            const authorize = findProperty(entry, 'authorize')
            if (!authorize) {
                context.report({
                    node: reportNode,
                    messageId: 'missing',
                    data: { type },
                })
                return
            }
            const value = authorize.method
                ? authorize.value
                : unwrap(authorize.value)
            if (findProperty(entry, 'docs') && returnsLiteralTrue(value)) {
                context.report({
                    node: authorize,
                    messageId: 'allowAll',
                    data: { type },
                })
            }
        }
        const checkOptions = (options, fallbackName, reportNode) => {
            const types = findProperty(options, 'types')
            const typesValue = types ? unwrap(types.value) : undefined
            if (typesValue?.type === 'ObjectExpression') {
                for (const p of typesValue.properties) {
                    const name = propertyName(p)
                    const entry =
                        p.type === 'Property' ? unwrap(p.value) : undefined
                    if (
                        name === undefined ||
                        entry?.type !== 'ObjectExpression'
                    )
                        continue
                    checkType(entry, name, p)
                }
                return
            }
            if (types) return
            checkType(options, fallbackName, reportNode)
        }
        return {
            CallExpression: (node) => {
                const factory = calleeName(node.callee)
                if (!factories.has(factory)) return
                const first = node.arguments
                    .map(unwrap)
                    .find((a) => a?.type === 'ObjectExpression')
                // The kit's object form: `{ decl, hooks }`; the hooks are
                // checked when inline, else where they are declared (typed hooks).
                const hooksProp = first && findProperty(first, 'hooks')
                const options = hooksProp ? unwrap(hooksProp.value) : first
                // An identifier argument is checked where it is declared (typed hooks).
                if (options?.type !== 'ObjectExpression') return
                const name = node.arguments
                    .map(unwrap)
                    .find(
                        (a) =>
                            a?.type === 'Literal' && typeof a.value === 'string'
                    )?.value
                checkOptions(options, name ?? factory, node)
            },
            VariableDeclarator: (node) => {
                const init =
                    node.init?.type === 'TSSatisfiesExpression'
                        ? undefined
                        : unwrap(node.init)
                if (
                    init?.type !== 'ObjectExpression' ||
                    !hookTypes.has(typeRefName(node.id.typeAnnotation))
                )
                    return
                checkOptions(init, node.id.name ?? 'hooks', node)
            },
            TSSatisfiesExpression: (node) => {
                const object = unwrap(node.expression)
                if (
                    object?.type !== 'ObjectExpression' ||
                    !hookTypes.has(typeRefName(node.typeAnnotation))
                )
                    return
                checkOptions(object, 'hooks', node)
            },
        }
    },
}
