import fs from 'node:fs'
import path from 'node:path'

import {
    codeFilesIn,
    importsOfFile,
    locate,
    withoutExtension,
} from '../app-layout.js'
import { filenameOf } from '../ast.js'

/**
 * HEURISTIC (warning). Every feature file is wired in
 * (directory-structure.md, section 4): a file nothing reaches is dead code
 * that still looks like part of its feature.
 *
 * - a page (`src/pages/`) is imported by `src/routes.ts`;
 * - a hydrated island (`src/islands/*-island.tsx`) is imported by
 *   `src/islands.ts`; a lazy island (`*-island.lazy.tsx`) by `islands.ts`
 *   or by another file in `src/islands/` (a nested `<Island load>`);
 * - a server function file (`src/server/functions/`) is imported by a
 *   registry in `src/queries/` or `src/mutations/`;
 * - a page model (`src/page-models/`) is imported by an island
 *   (`src/islands/`);
 * - a browser task (`src/browser-tasks/*.task.lazy.ts`) is loaded by
 *   `src/browser-tasks.ts`;
 * - a worker script (`src/browser-tasks/<name>.worker.ts`) is declared in
 *   a `workers` map of `src/browser-tasks.ts` (`armory-sim.worker.ts` is
 *   `armorySim: { wasm: ... }`): the kit writes a worker's CSP only from
 *   its declaration.
 *
 * The other files are read from disk as text (relative imports only;
 * type-only imports don't count), cached per file and mtime. Tests and
 * files in `fixtures/` or `tests/` folders are skipped. The report sits on
 * the file's first line.
 */
const SKIP = /\.(?:test|e2e\.test|probe|check)\.[cm]?[jt]sx?$/

/** A worker declaration in the task table: `armorySim: { wasm: true }`. */
const WORKER_ENTRY = /['"]?([A-Za-z_$][\w$-]*)['"]?\s*:\s*\{\s*wasm\s*:/g

/** `armorySim` -> `armory-sim`. */
const kebab = (name) =>
    name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

/** The worker names `src/browser-tasks.ts` declares, kebab-cased (none without the file). */
const declaredWorkers = (src) => {
    let text = ''
    try {
        text = fs.readFileSync(path.join(src, 'browser-tasks.ts'), 'utf8')
    } catch {
        return new Set()
    }
    return new Set([...text.matchAll(WORKER_ENTRY)].map((m) => kebab(m[1])))
}

const reachedBy = (files, target, { dynamicOnly = false } = {}) =>
    files.some((file) => {
        const imports = importsOfFile(file)
        return (
            imports.dynamics.has(target) ||
            (!dynamicOnly && imports.values.has(target))
        )
    })

const tableFile = (src, name) => [path.join(src, `${name}.ts`)]

export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                '(Heuristic, warning) Each page is in `routes.ts`, each island in `islands.ts` (or, if lazy, loaded by an island), each server function used by a registry, each page model read by an island, and each browser task and task worker in `browser-tasks.ts`.',
        },
        messages: {
            page: 'This page is not in the route table: no thunk in `src/routes.ts` imports it.',
            island: 'This island is not in the island table: no entry in `src/islands.ts` loads it.',
            lazyIsland:
                'Nothing loads this lazy island: no entry in `src/islands.ts` and no `import()` in `src/islands/` points at it.',
            serverFunction:
                'No registry imports this server function file. Server functions are reached only through `src/queries/` and `src/mutations/`.',
            pageModel:
                'No island reads this page model (`usePageModel`): no file in `src/islands/` imports it.',
            browserTask:
                'This browser task is not in the task table: no entry in `src/browser-tasks.ts` loads it.',
            taskWorker:
                'No `workers` map in `src/browser-tasks.ts` declares this worker script (`<name>.worker.ts` is `<nameCamel>: { wasm }`), so it would ship with no CSP of its own.',
        },
        schema: [],
    },
    create(context) {
        const filename = filenameOf(context)
        if (SKIP.test(filename)) return {}
        const where = locate(filename)
        if (where?.area !== 'src') return {}
        if (where.segments.some((s) => s === 'fixtures' || s === 'tests')) {
            return {}
        }
        const self = withoutExtension(path.resolve(filename))
        const { src, layer } = where
        const name = where.segments.at(-1)
        const check = () => {
            if (layer === 'pages') {
                return reachedBy(tableFile(src, 'routes'), self)
                    ? undefined
                    : 'page'
            }
            if (layer === 'islands' && /-island\.lazy\.tsx$/.test(name)) {
                const others = codeFilesIn(path.join(src, 'islands')).filter(
                    (f) => withoutExtension(f) !== self
                )
                const reached =
                    reachedBy(tableFile(src, 'islands'), self) ||
                    reachedBy(others, self, { dynamicOnly: true })
                return reached ? undefined : 'lazyIsland'
            }
            if (layer === 'islands' && /-island\.tsx$/.test(name)) {
                return reachedBy(tableFile(src, 'islands'), self)
                    ? undefined
                    : 'island'
            }
            if (layer === 'server/functions') {
                const registries = [
                    ...codeFilesIn(path.join(src, 'queries')),
                    ...codeFilesIn(path.join(src, 'mutations')),
                ]
                return reachedBy(registries, self)
                    ? undefined
                    : 'serverFunction'
            }
            if (layer === 'browser-tasks' && /\.task\.lazy\.ts$/.test(name)) {
                return reachedBy(tableFile(src, 'browser-tasks'), self)
                    ? undefined
                    : 'browserTask'
            }
            const worker = /^(.+)\.worker\.ts$/.exec(name)
            if (layer === 'browser-tasks' && worker) {
                return declaredWorkers(src).has(worker[1])
                    ? undefined
                    : 'taskWorker'
            }
            if (layer === 'page-models') {
                const islands = codeFilesIn(path.join(src, 'islands'))
                return reachedBy(islands, self) ? undefined : 'pageModel'
            }
            return undefined
        }
        return {
            Program: (program) => {
                const messageId = check()
                if (messageId) context.report({ node: program, messageId })
            },
        }
    },
}
