import {
    KEBAB,
    ROOT_FILES,
    SERVER_FOLDERS,
    SERVER_ROOT_FILES,
    TABLES,
    locate,
    stripTestMarker,
} from '../app-layout.js'
import { filenameOf } from '../ast.js'

/**
 * Layer-first placement (directory-structure.md, sections 2 and 4). Every
 * file under the app's `src/` (the nearest `src/` in its path) is:
 *
 * - a root table (`routes.ts`, `islands.ts`, `live-rooms.ts`,
 *   `resources.ts`, `security.ts`, `site.ts`, `sitemap-sources.ts`,
 *   `browser-tasks.ts`) or an allowed root file
 *   (`app.tsx`, `document.tsx`, `entry-client.tsx`, `entry-server.tsx`,
 *   `env.d.ts`, `theme.css`, the app's theme); or `src/server/layer.ts`, `room-hooks.ts`, `bindings.ts`;
 * - or in a layer folder whose suffix it carries: `lib/` plain `.ts` (or
 *   `.lazy.ts`), `schemas/` `.schema.ts`, `models/` `.model.ts`,
 *   `commands/` `.commands.ts`, `page-models/` `.page-model.ts`,
 *   `queries/` `.queries.ts`, `mutations/` `.mutations.ts`, `components/`
 *   `.component.tsx` (app components), `views/` plain `.tsx`, `islands/`
 *   `-island.tsx` / `-island.lazy.tsx` (or `.lazy.ts`), `pages/`
 *   `-page.tsx`, `browser-tasks/` `.task.lazy.ts` (or `.worker.ts`),
 *   `server/functions/`
 *   `.server.ts`,
 *   `server/programs/` `.programs.ts`, `server/services/` `.services.ts`.
 *
 * Names are kebab-case. Folders are flat, or hold one level of feature
 * subfolders (`views/planner/`). Tests, probes and type checks
 * (`x.model.test.ts`, `x.probe.ts`, `x.check.tsx`, and a view probe
 * `x.view.probe.tsx` beside the view `x.tsx`) sit next to the code: with
 * the test marker taken off, the name must fit the folder. Anything in
 * a `fixtures/` or `tests/` folder is skipped. Path only: cheap and robust.
 */
const NAME = '[a-z0-9]+(?:-[a-z0-9]+)*'
const PLAIN = new RegExp(`^${NAME}$`)

/** Per folder: name pattern (the base name with its extension) and a hint. */
const FOLDERS = {
    lib: [
        new RegExp(`^${NAME}(?:\\.lazy)?\\.ts$`),
        'plain `.ts` (or `.lazy.ts`)',
    ],
    schemas: [new RegExp(`^${NAME}\\.schema\\.ts$`), '`.schema.ts`'],
    models: [new RegExp(`^${NAME}\\.model\\.ts$`), '`.model.ts`'],
    commands: [new RegExp(`^${NAME}\\.commands\\.ts$`), '`.commands.ts`'],
    'page-models': [
        new RegExp(`^${NAME}\\.page-model\\.ts$`),
        '`.page-model.ts`',
    ],
    queries: [new RegExp(`^${NAME}\\.queries\\.ts$`), '`.queries.ts`'],
    mutations: [new RegExp(`^${NAME}\\.mutations\\.ts$`), '`.mutations.ts`'],
    components: [new RegExp(`^${NAME}\\.component\\.tsx$`), '`.component.tsx`'],
    views: [new RegExp(`^${NAME}\\.tsx$`), 'plain `.tsx`'],
    islands: [
        new RegExp(`^${NAME}-island(?:\\.lazy)?\\.tsx$|^${NAME}\\.lazy\\.ts$`),
        '`-island.tsx` (hydrated), `-island.lazy.tsx` (client-only) or `.lazy.ts`',
    ],
    pages: [new RegExp(`^${NAME}-page\\.tsx$`), '`-page.tsx`'],
    'browser-tasks': [
        new RegExp(`^${NAME}\\.(?:task\\.lazy|worker)\\.ts$`),
        '`.task.lazy.ts` (or `.worker.ts`, a worker script a task starts)',
    ],
    'server/functions': [new RegExp(`^${NAME}\\.server\\.ts$`), '`.server.ts`'],
    'server/programs': [
        new RegExp(`^${NAME}\\.programs\\.ts$`),
        '`.programs.ts`',
    ],
    'server/services': [
        new RegExp(`^${NAME}\\.services\\.ts$`),
        '`.services.ts`',
    ],
}

/** Kinds a plain name may not end in (they belong to `islands/` and `pages/`). */
const OTHER_KIND = /-(?:island|page)$/

const fitsFolder = (layer, base) => {
    const [pattern] = FOLDERS[layer]
    if (!pattern.test(base)) return false
    if (layer === 'lib' || layer === 'views') {
        return !OTHER_KIND.test(base.replace(/(?:\.lazy)?\.tsx?$/, ''))
    }
    return true
}

/** Does `base` fit the folder, as a code file or as a test of one? */
const fits = (layer, base) => {
    const tested = stripTestMarker(base)
    if (tested === undefined) return fitsFolder(layer, base)
    return (
        fitsFolder(layer, `${tested}.ts`) || fitsFolder(layer, `${tested}.tsx`)
    )
}

/** Kinds of the files allowed at the root of `src/`. */
const ROOT_KINDS = new Set(['table', 'shell', 'entry', 'env', 'theme'])

const rootFiles = () =>
    [...TABLES].map((t) => `${t}.ts`).concat([...ROOT_FILES.keys()])

export default {
    meta: {
        type: 'problem',
        docs: {
            description:
                "Every file under `src/` is a root table or allowed root file, or sits in a known layer folder with that folder's suffix; names are kebab-case and folders are flat (or one level of feature subfolders).",
        },
        messages: {
            unknownFolder:
                '`src/{{folder}}/` is not a layer folder. App code goes in `lib/`, `schemas/`, `models/`, `commands/`, `page-models/`, `queries/`, `mutations/`, `components/`, `views/`, `islands/`, `pages/`, `browser-tasks/` or `server/{functions,programs,services}/`.',
            unknownRootFile:
                '`{{name}}` is not an allowed file at the root of `{{where}}`. Allowed: {{allowed}}.',
            suffix: '`{{name}}` is in `{{layer}}/`, whose files are {{expected}}.',
            kebab: '`{{name}}` is not kebab-case (lowercase words joined by `-`).',
            tooDeep:
                '`{{layer}}/` is flat, or holds one level of feature subfolders (`{{layer}}/<feature>/`). Move this file up.',
        },
        schema: [],
    },
    create(context) {
        return {
            Program: (program) => {
                const where = locate(filenameOf(context))
                if (where?.area !== 'src') return
                const { segments, layer } = where
                if (segments.some((s) => s === 'fixtures' || s === 'tests')) {
                    return
                }
                const name = segments.at(-1)
                const report = (messageId, data) =>
                    context.report({ node: program, messageId, data })
                // A test of a root file sits beside it (`routes.test.ts`).
                const tested = stripTestMarker(name)
                const testsRootFile = (allowed) =>
                    tested !== undefined &&
                    (allowed.has(`${tested}.ts`) ||
                        allowed.has(`${tested}.tsx`))
                if (segments.length === 1) {
                    if (testsRootFile(new Set(rootFiles()))) return
                    if (!ROOT_KINDS.has(layer)) {
                        report('unknownRootFile', {
                            name,
                            where: 'src/',
                            allowed: rootFiles().join(', '),
                        })
                    }
                    return
                }
                if (segments[0] === 'server' && segments.length === 2) {
                    if (SERVER_FOLDERS.has(name)) return
                    if (testsRootFile(SERVER_ROOT_FILES)) return
                    if (layer !== 'server-root') {
                        report('unknownRootFile', {
                            name,
                            where: 'src/server/',
                            allowed: [...SERVER_ROOT_FILES].join(', '),
                        })
                    }
                    return
                }
                if (layer === 'unknown') {
                    const folder =
                        segments[0] === 'server'
                            ? `server/${segments[1]}`
                            : segments[0]
                    report('unknownFolder', { folder })
                    return
                }
                const depth = layer.startsWith('server/') ? 2 : 1
                const subfolders = segments.slice(depth, -1)
                if (subfolders.length > 1) return report('tooDeep', { layer })
                const badFolder = subfolders.find((s) => !KEBAB.test(s))
                if (badFolder) return report('kebab', { name: badFolder })
                if (!PLAIN.test(name.split('.')[0])) {
                    return report('kebab', { name })
                }
                if (!fits(layer, name)) {
                    report('suffix', {
                        name,
                        layer,
                        expected: FOLDERS[layer][1],
                    })
                }
            },
        }
    },
}
