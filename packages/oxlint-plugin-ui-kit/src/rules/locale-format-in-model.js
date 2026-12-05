import { memberPropertyName, staticMemberPath, unwrap } from '../ast.js'

/**
 * Servers send times as epoch ms; formatting happens only in model
 * selectors, with a fixed locale and time zone, so the server render and the
 * browser print the same text (no hydration mismatch, no "server's locale").
 *
 * - `x.toLocaleString/DateString/TimeString(...)` and `new Intl.*Format(...)`
 *   / `Intl.*Format(...)` are reported outside `.model.ts`.
 * - Inside `.model.ts` the first argument must be an explicit locale (not
 *   missing, `undefined` or `[]`).
 * - Date/time formatting must also pass `timeZone` in its options:
 *   `toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat`, and
 *   `toLocaleString` when its receiver is `new Date(...)` or its options
 *   carry a date/time field (`dateStyle`, `hour`, ...).
 *   `Intl.RelativeTimeFormat` has no time zone and only needs the locale.
 *
 * HEURISTIC limits: `n.toLocaleString("en-US")` on a `Date` held in a
 * variable is indistinguishable from a number, so it is not required to pass
 * `timeZone`. Options must be an object literal, or an identifier bound to
 * one in the same file; anything else is reported as unverifiable.
 */
const LOCALE_METHODS = new Set([
    'toLocaleString',
    'toLocaleDateString',
    'toLocaleTimeString',
])
const ALWAYS_ZONED = new Set([
    'toLocaleDateString',
    'toLocaleTimeString',
    'Intl.DateTimeFormat',
])
const DATE_FIELDS = new Set([
    'dateStyle',
    'timeStyle',
    'weekday',
    'era',
    'year',
    'month',
    'day',
    'dayPeriod',
    'hour',
    'minute',
    'second',
    'fractionalSecondDigits',
    'timeZoneName',
])

const isModelFile = (filename) => /\.model\.tsx?$/.test(filename)

/** Resolves an identifier to the object literal it is initialised with, if any. */
const resolveObject = (context, node) => {
    const target = unwrap(node)
    if (target?.type === 'ObjectExpression') return target
    if (
        target?.type !== 'Identifier' ||
        typeof context.sourceCode?.getScope !== 'function'
    )
        return undefined
    let scope = context.sourceCode.getScope(target)
    while (scope) {
        const variable = scope.set?.get(target.name)
        if (variable) {
            const def = variable.defs.find((d) => d.type === 'Variable')
            const init = unwrap(def?.node?.init)
            return init?.type === 'ObjectExpression' ? init : undefined
        }
        scope = scope.upper
    }
    return undefined
}

const propertyNames = (object) =>
    new Set(
        object.properties
            .filter((p) => p.type === 'Property' && !p.computed)
            .map((p) =>
                p.key.type === 'Identifier' ? p.key.name : p.key.value
            )
    )

const isMissingLocale = (arg) => {
    const target = unwrap(arg)
    if (target === undefined) return true
    if (target.type === 'Identifier' && target.name === 'undefined') return true
    return target.type === 'ArrayExpression' && target.elements.length === 0
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                '`toLocale*String` / `Intl.*Format` only in `.model.ts` selectors, always with an explicit locale, and with `timeZone` for dates and times.',
        },
        messages: {
            outsideModel:
                '`{{what}}` formats outside a model. Send epoch ms / raw numbers and format in a `.model.ts` selector so server and browser print the same text.',
            noLocale:
                '`{{what}}` needs an explicit locale (e.g. `"en-US"`); the default differs between workerd and each browser.',
            noTimeZone:
                '`{{what}}` formats a date/time and needs `timeZone` (e.g. `"UTC"`) in its options; the default differs between workerd and each browser.',
            unverifiable:
                '`{{what}}` options are not an object literal in this file, so the lint cannot check `timeZone`. Inline the options or bind them to a local `const`.',
        },
        schema: [],
    },
    create(context) {
        const filename = context.filename ?? context.getFilename?.() ?? ''
        const inModel = isModelFile(filename)

        const check = (node, what, args, receiver) => {
            if (!inModel)
                return context.report({
                    node,
                    messageId: 'outsideModel',
                    data: { what },
                })
            if (isMissingLocale(args[0]))
                return context.report({
                    node,
                    messageId: 'noLocale',
                    data: { what },
                })
            const optionsArg = args[1]
            const options =
                optionsArg === undefined
                    ? undefined
                    : resolveObject(context, optionsArg)
            const names = options ? propertyNames(options) : new Set()
            const receiverIsDate =
                unwrap(receiver)?.type === 'NewExpression' &&
                unwrap(unwrap(receiver).callee)?.name === 'Date'
            const zoned =
                ALWAYS_ZONED.has(what) ||
                receiverIsDate ||
                [...names].some((n) => DATE_FIELDS.has(n))
            if (!zoned) return
            if (optionsArg !== undefined && options === undefined) {
                return context.report({
                    node,
                    messageId: 'unverifiable',
                    data: { what },
                })
            }
            if (!names.has('timeZone'))
                context.report({
                    node,
                    messageId: 'noTimeZone',
                    data: { what },
                })
        }

        const intlFormat = (callee) => {
            const path = staticMemberPath(callee)
            return path !== undefined && /^Intl\.\w+Format$/.test(path)
                ? path
                : undefined
        }

        return {
            CallExpression: (node) => {
                const callee = unwrap(node.callee)
                const intl = intlFormat(callee)
                if (intl) return check(node, intl, node.arguments)
                const method = memberPropertyName(callee)
                if (method !== undefined && LOCALE_METHODS.has(method)) {
                    check(node, method, node.arguments, callee.object)
                }
            },
            NewExpression: (node) => {
                const intl = intlFormat(node.callee)
                if (intl) check(node, intl, node.arguments)
            },
        }
    },
}
