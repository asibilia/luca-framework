import { locate, locateImport, targetBase } from '../app-layout.js'
import { filenameOf, moduleSourceVisitor } from '../ast.js'

/**
 * HEURISTIC (warning). Base names are feature names (directory-structure.md,
 * "Base names are feature names"): with layer-first folders, one base name
 * per feature across every layer is what keeps a feature findable.
 *
 * - A file in a layer folder under `src/` starts with a known feature: the
 *   base name is the feature, or the feature then `-` or `.`
 *   (`planner.model.ts`, `planner-trace.model.ts`, `planner-island.tsx`).
 * - A feature subfolder (`views/planner/`) is a known feature.
 * - Importing another feature's private kinds (a view, an island or a
 *   command) is reported. A file's feature is the longest known feature its
 *   base name starts with; a sub-feature registered on its own
 *   (`planner-trace`) and its parent (`planner`) may use each other's.
 *
 * The known features come from the rule option `features`, or else from
 * the shared setting `settings["ui-kit"].features` (the app's list, the
 * same names as its `docs/feature-map/` pages). The setting is the easy way
 * with the preset: an app's root `rules` can't change a rule the preset
 * turns on in an override, but `settings` reach every rule. With no list
 * the rule reports nothing. `lib/` is exempt: it holds shared helpers and constant
 * data, not features, and imports nothing of the app's but `lib/`. So is
 * `components/`: app components are shared parts (`gear-slot`). Root
 * tables, the shell, the entries and `src/server/` root files are not in a
 * feature either.
 */
const PRIVATE_KINDS = new Set(['views', 'islands', 'commands'])
const EXEMPT_LAYERS = new Set([
    'lib',
    'components',
    'table',
    'shell',
    'entry',
    'env',
    'server-root',
    'unknown',
])

/** Is one feature the other, or a sub-feature of it (`planner-trace` of `planner`)? */
const related = (a, b) =>
    a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`)

/** The longest feature `base` belongs to, or undefined. */
const featureOf = (base, features) =>
    features.find(
        (f) =>
            base === f || base.startsWith(`${f}-`) || base.startsWith(`${f}.`)
    )

export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                '(Heuristic, warning) File base names and feature subfolders start with a known feature (option `features`, or `settings["ui-kit"].features`); no importing another feature\'s views, islands or commands.',
        },
        messages: {
            unknownFeature:
                '`{{name}}` does not start with a known feature ({{features}}). Name the file after its feature (`<feature>.model.ts`, `<feature>-<part>-island.tsx`), or register the feature.',
            unknownFolder:
                '`{{folder}}/` is not a known feature ({{features}}). Feature subfolders are named after a feature.',
            crossFeature:
                '`{{source}}` is a {{kind}} of feature `{{other}}`, imported from feature `{{own}}`. Views, islands and commands are private to their feature: share through a model, a page model or a registry.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    features: { type: 'array', items: { type: 'string' } },
                },
                additionalProperties: false,
            },
        ],
    },
    create(context) {
        const features = [
            ...(context.options?.[0]?.features ??
                context.settings?.['ui-kit']?.features ??
                []),
        ].sort((a, b) => b.length - a.length)
        if (features.length === 0) return {}
        const filename = filenameOf(context)
        const where = locate(filename)
        if (where?.area !== 'src' || EXEMPT_LAYERS.has(where.layer)) return {}
        if (where.segments.some((s) => s === 'fixtures' || s === 'tests')) {
            return {}
        }
        const listed = features.join(', ')
        const base = targetBase(filename)
        const own = featureOf(base, features)
        const depth = where.layer.startsWith('server/') ? 2 : 1
        const subfolders = where.segments.slice(depth, -1)

        const checkImport = (node, source) => {
            if (own === undefined) return
            const located = locateImport(filename, source)
            const target = located?.where
            if (target?.area !== 'src' || !PRIVATE_KINDS.has(target.layer)) {
                return
            }
            const other = featureOf(targetBase(located.target), features)
            if (other === undefined || related(own, other)) return
            const kind = target.layer.replace(/s$/, '')
            context.report({
                node,
                messageId: 'crossFeature',
                data: { source, kind, other, own },
            })
        }

        return {
            Program: (program) => {
                for (const folder of subfolders) {
                    if (!features.includes(folder)) {
                        context.report({
                            node: program,
                            messageId: 'unknownFolder',
                            data: { folder, features: listed },
                        })
                    }
                }
                if (own === undefined) {
                    context.report({
                        node: program,
                        messageId: 'unknownFeature',
                        data: { name: where.segments.at(-1), features: listed },
                    })
                }
            },
            ...moduleSourceVisitor(checkImport),
        }
    },
}
