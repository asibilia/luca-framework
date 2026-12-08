import {
    KIT_SUBPATHS,
    isTestFile,
    kitSubpath,
    locate,
    locateImport,
} from '../app-layout.js'
import { filenameOf, isTypeOnlyImport, moduleSourceVisitor } from '../ast.js'
import {
    LAZY_THUNK,
    MATRIX,
    THUNK,
    TYPE,
    VALUE,
    cellFor,
    componentCssOwner,
    describeRow,
    targetKey,
} from '../import-matrix.js'

/**
 * The import matrix (directory-structure.md, section 3), on direct imports,
 * one file at a time:
 *
 * - **App folders:** a relative specifier is resolved to a path and placed
 *   by the nearest `src/` (`../models/planner.model` is `models/`,
 *   `../islands` is the `islands.ts` table). The importing file's row says
 *   whether that folder is allowed: as any import, `type` (`import type`
 *   only), `thunk` (only `import()`), or `.lazy` thunk (`import()` of a
 *   `.lazy` module). A folder missing from the row is forbidden, even
 *   type-only.
 * - **Kit subpaths** by name: a value import of a subpath the row does not
 *   list is reported; type-only kit imports are erased and allowed. The bare
 *   `@alecsibilia/ui-kit` has no entry and is always reported, as is a
 *   subpath the kit does not export. A row may allow only some names of
 *   a subpath (`components/` imports just `For` and `Match` from `/view`).
 * - **The theme:** only `src/document.tsx` imports `src/theme.css`.
 * - **Component stylesheets:** only `src/components/x.component.tsx`
 *   imports `src/components/x.component.css`.
 *
 * Rows exist for every layer folder, the tables, the shell (`app.tsx`,
 * `document.tsx`), the entries, `src/server/` root files, `worker/` and
 * `alchemy.run.ts`. Tests (`*.test.ts(x)`, `*.e2e.test.ts`, `*.probe.ts`,
 * `*.check.tsx`) may import anything. `?raw` / `?url` imports (text, not
 * code), other packages, and files outside the app's `src/` are not
 * checked; Effect values and Solid are `no-effect-value-import` and
 * `no-solid-imports`.
 */
const LAZY = /\.lazy(?:\.[cm]?[jt]sx?)?$/

const fromLabel = (where) => {
    if (where.area === 'worker') return '`worker/`'
    if (where.area === 'alchemy') return '`alchemy.run.ts`'
    if (where.layer === 'table') return `\`${where.name}.ts\``
    if (where.layer === 'shell' || where.layer === 'entry') {
        return `\`${where.rel}\``
    }
    if (where.layer === 'server-root') return `\`server/${where.name}.ts\``
    return `\`${where.layer}/\``
}

const targetLabel = (where) => {
    if (where.area !== 'src') return fromLabel(where)
    const key = targetKey(where)
    if (key.startsWith('table:')) return `\`${where.name}.ts\``
    return fromLabel(where)
}

/** Does this static import name only `names` (type-only specifiers aside)? */
const importsOnlyNames = (node, names) => {
    const specifiers = node.specifiers ?? []
    return (
        node.type === 'ImportDeclaration' &&
        specifiers.length > 0 &&
        specifiers.every(
            (s) =>
                s.type === 'ImportSpecifier' &&
                (s.importKind === 'type' ||
                    names.includes(s.imported.name ?? s.imported.value))
        )
    )
}

const rowOf = (where) => {
    if (where.area === 'worker') return MATRIX.worker
    if (where.area === 'alchemy') return MATRIX.alchemy
    return MATRIX[where.layer]
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Each layer imports only the app folders and kit subpaths the import matrix allows (relative specifiers resolved to a folder; kit subpaths by name; tests import anything).',
        },
        messages: {
            folder: '{{from}} may not import {{target}}. {{from}} imports: {{allowed}}.',
            typeOnly:
                '{{from}} imports {{target}} type-only: write `import type`.',
            thunkOnly:
                '{{from}} reaches {{target}} only through a lazy thunk (`() => import(...)`), so each one stays its own chunk.',
            lazyOnly:
                '{{from}} reaches another island only as a client-only chunk: `() => import("./x-island.lazy.tsx")` (a `.lazy` module).',
            kit: '{{from}} may not import `@alecsibilia/ui-kit/{{subpath}}`. {{from}} imports: {{allowed}}.',
            kitNames:
                '{{from}} imports only {{names}} from `@alecsibilia/ui-kit/{{subpath}}`. {{from}} imports: {{allowed}}.',
            bareKit:
                '`@alecsibilia/ui-kit` has no bare entry: import the subpath for the layer (`/logic`, `/view`, `/ui`, `/server`, ...).',
            unknownKit:
                '`@alecsibilia/ui-kit/{{subpath}}` is not a subpath the kit exports.',
            theme: '`src/theme.css` is imported only by `src/document.tsx`.',
            componentCss:
                '`src/{{sheet}}` is imported only by `src/{{owner}}`.',
        },
        schema: [],
    },
    create(context) {
        const filename = filenameOf(context)
        if (isTestFile(filename)) return {}
        const from = locate(filename)
        const row = from && rowOf(from)
        if (!row) return {}
        const fromText = fromLabel(from)
        const allowed = describeRow(row)
        const selfLazy = LAZY.test(filename)
        const kitAllowed = new Set([
            ...row.kit,
            ...(selfLazy ? (row.lazyKit ?? []) : []),
        ])
        const report = (node, messageId, data = {}) =>
            context.report({
                node,
                messageId,
                data: { from: fromText, allowed, ...data },
            })

        const checkKit = (node, subpath) => {
            if (subpath === '') return report(node, 'bareKit')
            if (!KIT_SUBPATHS.has(subpath)) {
                return report(node, 'unknownKit', { subpath })
            }
            if (isTypeOnlyImport(node)) return
            const base = subpath.replace(
                /\/(?:jsx-runtime|jsx-dev-runtime|styles\.css)$/,
                ''
            )
            if (kitAllowed.has(base)) return
            const names = row.kitNames?.[base]
            if (names === undefined) return report(node, 'kit', { subpath })
            if (!importsOnlyNames(node, names)) {
                const list = names.map((n) => `\`${n}\``).join(' and ')
                report(node, 'kitNames', { subpath, names: list })
            }
        }

        const checkApp = (node, source) => {
            const located = locateImport(filename, source)
            const where = located?.where
            if (!where || where.area !== 'src' || where.layer === 'unknown') {
                return
            }
            if (where.layer === 'env') return
            if (where.layer === 'theme') {
                const isDocument =
                    from.area === 'src' && from.rel === 'document.tsx'
                if (!isDocument) report(node, 'theme')
                return
            }
            const owner = componentCssOwner(where)
            if (owner !== undefined) {
                const isOwner = from.area === 'src' && from.rel === owner
                if (!isOwner) {
                    report(node, 'componentCss', { sheet: where.rel, owner })
                }
                return
            }
            const dynamic = node.type === 'ImportExpression'
            const typeOnly = !dynamic && isTypeOnlyImport(node)
            const target = targetLabel(where)
            const cell = cellFor(row, where)
            if (!cell) return report(node, 'folder', { target })
            if (cell === VALUE) return
            if (typeOnly) return
            if (cell === TYPE) return report(node, 'typeOnly', { target })
            if (cell === THUNK && !dynamic) {
                return report(node, 'thunkOnly', { target })
            }
            if (cell === LAZY_THUNK && (!dynamic || !LAZY.test(source))) {
                report(node, 'lazyOnly', { target })
            }
        }

        return moduleSourceVisitor((node, source) => {
            if (typeof source !== 'string' || source.includes('?')) return
            const subpath = kitSubpath(source)
            if (subpath !== undefined) return checkKit(node, subpath)
            checkApp(node, source)
        })
    },
}
