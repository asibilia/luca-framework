import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmdirSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

import {
    addTableEntry,
    editFeatures,
    ISLAND_TABLE,
    removeTableEntries,
    ROUTE_TABLE,
    tableKeys,
} from './feature-registry.ts'
import {
    FEATURE_NAME,
    featureNames,
    islandEntry,
    routeEntry,
    starterFiles,
    type StarterFile,
} from './feature-templates.ts'
import { featureFiles, readAppFeatures } from './feature.ts'

/**
 * `ui-kit feature <name> --add` and `--remove`, as plans: what would be
 * created, deleted and edited, what is left for the user to do by hand, and
 * which other files import the feature. Planning reads the app and writes
 * nothing; `applyFeaturePlan` carries a plan out. Paths are from the app's
 * folder.
 */
export interface FeaturePlan {
    /** Files to write (`--add`). */
    readonly create: readonly StarterFile[]
    /** Files to delete (`--remove`). */
    readonly remove: readonly string[]
    /** Registry files to rewrite: the island table, the route table, `.oxlintrc.json`. */
    readonly edit: readonly (StarterFile & { readonly summary: string })[]
    /** Changes the kit could not make safely, for the user to make by hand. */
    readonly manual: readonly string[]
    /** Other files that still import the removed files once the plan is applied. */
    readonly importers: readonly {
        readonly file: string
        readonly specifier: string
    }[]
    /** Why the plan must not be applied (bad name, a file in the way); empty when it may. */
    readonly problems: readonly string[]
}

const read = (appDir: string, path: string) => {
    const full = resolve(appDir, path)
    return existsSync(full) ? readFileSync(full, 'utf8') : undefined
}

const nameProblems = (name: string): string[] =>
    FEATURE_NAME.test(name)
        ? []
        : [
              `"${name}" is not a kebab-case feature name (lowercase letters and digits, words joined by "-", starting with a letter).`,
          ]

/**
 * Plan `--add`: the starter files (model and its test, view, island, page),
 * the island and route table entries, and the feature in the lint config's
 * feature list. Refuses (in `problems`) a bad name, any starter file that
 * exists, and an island or route key already in its table: nothing is ever
 * overwritten.
 */
export function planFeatureAdd({
    appDir,
    name,
}: {
    readonly appDir: string
    readonly name: string
}): FeaturePlan {
    const empty = {
        create: [],
        remove: [],
        edit: [],
        manual: [],
        importers: [],
    }
    const bad = nameProblems(name)
    if (bad.length > 0) return { ...empty, problems: bad }
    const names = featureNames(name)
    const create = starterFiles(names)
    const problems = create
        .filter((file) => existsSync(resolve(appDir, file.path)))
        .map((file) => `${file.path} already exists; nothing was written.`)
    const edit: FeaturePlan['edit'][number][] = []
    const manual: string[] = []

    const tables = [
        {
            path: 'src/islands.ts',
            anchor: ISLAND_TABLE,
            key: names.camel,
            entry: islandEntry(names),
            what: `island \`${names.camel}\``,
            before: undefined,
        },
        {
            path: 'src/routes.ts',
            anchor: ROUTE_TABLE,
            key: names.pascal,
            entry: routeEntry(names),
            what: `route \`${names.pascal}\` (\`/${name}\`)`,
            before: 'NotFound',
        },
    ]
    for (const table of tables) {
        const source = read(appDir, table.path)
        if (source === undefined) {
            manual.push(
                `${table.path} is missing: create it and add the ${table.what}:\n${table.entry}`
            )
            continue
        }
        if (
            tableKeys({
                source,
                anchor: table.anchor,
                test: () => true,
            }).includes(table.key)
        ) {
            problems.push(
                `${table.path} already has \`${table.key}\`; pick another feature name.`
            )
            continue
        }
        const next = addTableEntry({ source, ...table })
        if (next === undefined) {
            manual.push(
                `Add the ${table.what} to ${table.path}:\n${table.entry}`
            )
        } else {
            edit.push({
                path: table.path,
                content: next,
                summary: `add the ${table.what}`,
            })
        }
    }
    const routes = edit.find((e) => e.path === 'src/routes.ts')
    if (routes && !/\blazyPage\b/.test(read(appDir, 'src/routes.ts') ?? '')) {
        manual.push(
            "Import `lazyPage` in src/routes.ts: `import { lazyPage } from '@alecsibilia/ui-kit/logic'`."
        )
    }

    const config = read(appDir, '.oxlintrc.json')
    const withFeature =
        config === undefined
            ? undefined
            : editFeatures({
                  config,
                  change: (features) =>
                      features.includes(name) ? features : [...features, name],
              })
    if (withFeature !== undefined) {
        edit.push({
            path: '.oxlintrc.json',
            content: withFeature,
            summary: `add "${name}" to settings["ui-kit"].features`,
        })
    } else if (!readAppFeatures(appDir).includes(name)) {
        manual.push(
            `Add "${name}" to settings["ui-kit"].features in .oxlintrc.json (lint's feature-name rule reads it).`
        )
    }
    return { create, remove: [], edit, manual, importers: [], problems }
}

const CODE = /\.(?:[cm]?[jt]sx?)$/
const SKIP_DIRS = new Set([
    'node_modules',
    'dist',
    '.ui-kit',
    '.git',
    '.wrangler',
])

function codeFiles(dir: string): string[] {
    if (!existsSync(dir)) return []
    return readdirSync(dir).flatMap((entry) => {
        if (SKIP_DIRS.has(entry)) return []
        const full = join(dir, entry)
        if (statSync(full).isDirectory()) return codeFiles(full)
        return CODE.test(entry) ? [full] : []
    })
}

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g

const withoutExtension = (path: string) => path.replace(CODE, '')

/** The distinct relative import specifiers in `text` that resolve to one of `targets` (absolute, no extension). */
function importsOf({
    file,
    text,
    targets,
}: {
    readonly file: string
    readonly text: string
    readonly targets: ReadonlySet<string>
}): string[] {
    const specifiers = [...text.matchAll(SPECIFIER)].map((m) => m[1] ?? '')
    return [...new Set(specifiers)].filter(
        (s) =>
            s.startsWith('.') &&
            targets.has(withoutExtension(resolve(dirname(file), s)))
    )
}

/**
 * The files of the app (outside `node_modules`, `dist` and `.ui-kit`) that
 * import any of `removed` with a relative import, value, type or `import()`,
 * reading `pending` (path to new text) in place of what is on disk.
 */
export function featureImporters({
    appDir,
    removed,
    pending = {},
}: {
    readonly appDir: string
    readonly removed: readonly string[]
    readonly pending?: Readonly<Record<string, string>>
}): FeaturePlan['importers'][number][] {
    const gone = new Set(removed.map((p) => resolve(appDir, p)))
    const targets = new Set([...gone].map(withoutExtension))
    return codeFiles(resolve(appDir))
        .filter((file) => !gone.has(file))
        .flatMap((file) => {
            const path = relative(appDir, file)
            const text = pending[path] ?? readFileSync(file, 'utf8')
            return importsOf({ file, text, targets }).map((specifier) => ({
                file: path,
                specifier,
            }))
        })
        .sort((a, b) => a.file.localeCompare(b.file))
}

/**
 * Plan `--remove`: every file `ui-kit feature <name>` lists (files of a
 * longer registered feature excluded), the island and route table entries
 * whose thunk imports one of them, and the name in the lint config's
 * feature list; then every other file that would still import a removed
 * file (to fix by hand).
 */
export function planFeatureRemove({
    appDir,
    name,
}: {
    readonly appDir: string
    readonly name: string
}): FeaturePlan {
    const empty = {
        create: [],
        remove: [],
        edit: [],
        manual: [],
        importers: [],
    }
    const bad = nameProblems(name)
    if (bad.length > 0) return { ...empty, problems: bad }
    const features = readAppFeatures(appDir)
    const remove = featureFiles(appDir, name, { features })
    const edit: FeaturePlan['edit'][number][] = []
    const gone = new Set(
        remove.map((p) => withoutExtension(resolve(appDir, p)))
    )

    for (const table of [
        { path: 'src/islands.ts', anchor: ISLAND_TABLE, kind: 'island' },
        { path: 'src/routes.ts', anchor: ROUTE_TABLE, kind: 'route' },
    ]) {
        const source = read(appDir, table.path)
        if (source === undefined) continue
        const file = resolve(appDir, table.path)
        const test = (text: string) =>
            importsOf({ file, text, targets: gone }).length > 0
        const keys = tableKeys({ source, anchor: table.anchor, test })
        const next = removeTableEntries({ source, anchor: table.anchor, test })
        if (next !== undefined) {
            edit.push({
                path: table.path,
                content: next,
                summary: `remove ${table.kind} ${keys.map((k) => `\`${k}\``).join(', ')}`,
            })
        }
    }
    const config = read(appDir, '.oxlintrc.json')
    const withoutFeature =
        config === undefined
            ? undefined
            : editFeatures({
                  config,
                  change: (list) => list.filter((f) => f !== name),
              })
    if (withoutFeature !== undefined) {
        edit.push({
            path: '.oxlintrc.json',
            content: withoutFeature,
            summary: `remove "${name}" from settings["ui-kit"].features`,
        })
    }
    const problems =
        remove.length === 0 && edit.length === 0
            ? [`No files or registry entries for feature "${name}".`]
            : []
    const pending = Object.fromEntries(edit.map((e) => [e.path, e.content]))
    const importers = featureImporters({ appDir, removed: remove, pending })
    return { create: [], remove, edit, manual: [], importers, problems }
}

/** Carry out a plan: write, edit, then delete (and drop folders the deletes empty). */
export function applyFeaturePlan({
    appDir,
    plan,
}: {
    readonly appDir: string
    readonly plan: FeaturePlan
}): void {
    if (plan.problems.length > 0) {
        throw new Error(`refusing to apply: ${plan.problems.join(' ')}`)
    }
    for (const file of [...plan.create, ...plan.edit]) {
        const full = resolve(appDir, file.path)
        mkdirSync(dirname(full), { recursive: true })
        writeFileSync(full, file.content)
    }
    const src = resolve(appDir, 'src')
    for (const path of plan.remove) {
        const full = resolve(appDir, path)
        rmSync(full, { force: true })
        // A feature subfolder left empty goes too (never a layer folder or `src/`).
        let dir = dirname(full)
        while (
            dir.startsWith(`${src}/`) &&
            relative(src, dir).includes('/') &&
            existsSync(dir) &&
            readdirSync(dir).length === 0
        ) {
            rmdirSync(dir)
            dir = dirname(dir)
        }
    }
}

/** The plan as the CLI prints it. `applied` is false for a dry run. */
export function describeFeaturePlan({
    plan,
    applied,
}: {
    readonly plan: FeaturePlan
    readonly applied: boolean
}): string {
    const lines: string[] = []
    const section = (title: string, items: readonly string[]) => {
        if (items.length === 0) return
        lines.push(title, ...items.map((item) => `  ${item}`))
    }
    if (plan.problems.length > 0) {
        section('Refused:', plan.problems)
        return lines.join('\n')
    }
    section(
        applied ? 'Created:' : 'Would create:',
        plan.create.map((f) => f.path)
    )
    section(applied ? 'Deleted:' : 'Would delete:', plan.remove)
    section(
        applied ? 'Updated:' : 'Would update:',
        plan.edit.map((e) => `${e.path}: ${e.summary}`)
    )
    section('Still to do by hand:', plan.manual)
    section(
        'Still imported by (fix these by hand):',
        plan.importers.map((i) => `${i.file} imports '${i.specifier}'`)
    )
    return lines.join('\n')
}
