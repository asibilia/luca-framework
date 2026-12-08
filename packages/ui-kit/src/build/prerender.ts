import { access, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { loadRoutes, loadSecurity, loadTaskWorkers } from './app-modules.ts'
import { checkAppHeaders, checkHeadersLimits } from './headers.ts'

import { prerenderedPathsOf } from '../logic/route-table.ts'
import {
    BASE_HEADERS,
    contentSecurityPolicy,
    IMMUTABLE_ASSET_HEADERS,
    prerenderedFile,
    SEO_FILE_HEADERS,
    scriptHashes,
    workerScriptPolicy,
} from '../worker/security.ts'

/**
 * `ui-kit prerender` (a build step, after `vite build`): runs the prerender
 * build (`UI_KIT_BUILD=prerender vite build`, the cli does it first), then
 * renders the pages whose render mode is `prerender` through that build's
 * Worker (`dist/prerender/server/server.js`; the deployed Worker stubs those
 * pages out) into the deployed client assets, and writes
 * `dist/client/_headers`: each page's CSP (its inline scripts' SHA-256
 * hashes, and the app's `src/security.ts` options), the headers every asset carries, a year's `immutable`
 * caching for the hashed `/assets/*`, and each worker script's own CSP
 * (the workers `src/browser-tasks.ts` declares; a `src/browser-tasks/`
 * worker it doesn't declare fails the build). The app's own rules (Vite's
 * copy of `public/_headers`) follow the kit's; they may not set a CSP, and
 * the whole file must fit Cloudflare's `_headers` limits.
 *
 * The two builds name their client entry differently (the Solid plugin
 * stamps a random build id into it), so the HTML's `/assets/…` URLs are
 * mapped from the prerender build's manifest to the deployed one's by
 * source module, and the hashes are computed after that. The prerender
 * gets no bindings: a page that calls a server function while rendering
 * fails here.
 */

type Manifest = Record<
    string,
    {
        readonly file?: string
        readonly css?: readonly string[]
        readonly src?: string
    }
>

/**
 * The source module a manifest entry was built from: its `src`, or its key.
 * Vite lists a worker script a task starts (`new Worker(new URL(...))`)
 * under a `_worker_<built file>` key, with its source only in `src`.
 */
function sourceOf({
    key,
    entry,
}: {
    key: string
    entry: Manifest[string]
}): string {
    return typeof entry.src === 'string' ? entry.src : key
}

async function readManifest(clientDir: string): Promise<Manifest> {
    return JSON.parse(
        await readFile(resolve(clientDir, '.vite/manifest.json'), 'utf8')
    ) as Manifest
}

/**
 * A manifest key that survives a rebuild: source modules keep their key;
 * shared chunks (`_components-<hash>.js`) lose the hash, which differs
 * between the two builds whenever the chunk's contents do.
 */
function stableKey(key: string): string {
    return key.startsWith('_') ? key.replace(/-[\w-]{8}(\.\w+)$/, '$1') : key
}

/** Prerender-build asset path → deployed asset path, by source module (or shared chunk name). */
function assetMap(from: Manifest, to: Manifest): Map<string, string> {
    const map = new Map<string, string>()
    const targets = new Map(
        Object.entries(to).map(([key, entry]) => [stableKey(key), entry])
    )
    for (const [key, entry] of Object.entries(from)) {
        const target = targets.get(stableKey(key))
        if (!target || typeof entry !== 'object') continue
        if (entry.file && target.file) map.set(entry.file, target.file)
        ;(entry.css ?? []).forEach((css, i) => {
            const targetCss = target.css?.[i]
            if (targetCss) map.set(css, targetCss)
        })
    }
    return map
}

/** Every `/assets/…` URL the page names must exist in the deployed build. */
async function checkAssets(
    CLIENT_DIR: string,
    path: string,
    html: string
): Promise<void> {
    for (const [, asset] of html.matchAll(/(\/assets\/[\w.-]+\.(?:js|css))/g)) {
        try {
            await access(resolve(CLIENT_DIR, `.${asset}`))
        } catch {
            throw new Error(`prerender ${path}: ${asset} is not in dist/client`)
        }
    }
}

/** `armorySim` → `armory-sim`. */
function kebab(name: string): string {
    return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

/** A worker script's source in `src/browser-tasks/`; group 1 is its base name. */
const TASK_WORKER = /^src\/browser-tasks\/([^/]+)\.worker\.[cm]?[jt]s$/

/**
 * A declared worker's built script (`assets/armory-sim.worker-<hash>.js`):
 * the one manifest entry whose source ({@link sourceOf}) is
 * `src/browser-tasks/<kebab-name>.worker.ts` (`armorySim` →
 * `armory-sim.worker.ts`), the same place {@link checkUndeclaredWorkers}
 * looks. Only worker sources there match, so neither a task chunk with the
 * same base name nor a same-named file elsewhere takes the rule.
 */
function workerScript({
    manifest,
    name,
}: {
    manifest: Manifest
    name: string
}): string {
    const source = `${kebab(name)}.worker`
    const matches = Object.entries(manifest).filter(
        ([key, entry]) =>
            entry.file !== undefined &&
            TASK_WORKER.exec(sourceOf({ key, entry }))?.[1] === kebab(name)
    )
    if (matches.length === 1) {
        return matches[0]?.[1].file ?? ''
    }
    throw new Error(
        matches.length === 0
            ? `prerender: the worker "${name}" in src/browser-tasks.ts has no built script in Vite's manifest (expected src/browser-tasks/${source}.ts).`
            : `prerender: the worker "${name}" in src/browser-tasks.ts matches more than one module named ${source}.ts in Vite's manifest; keep exactly one, in src/browser-tasks/.`
    )
}

/** `armory-sim` → `armorySim`. */
function camel(name: string): string {
    return name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())
}

/**
 * Fails when Vite's manifest has a worker script in `src/browser-tasks/`
 * that no entry of `src/browser-tasks.ts` declares: the kit writes a
 * worker's CSP only from its declaration, so it would ship with none.
 */
function checkUndeclaredWorkers({
    manifest,
    declared,
}: {
    manifest: Manifest
    declared: Iterable<string>
}): void {
    const names = new Set([...declared].map(kebab))
    for (const [key, entry] of Object.entries(manifest)) {
        const source = sourceOf({ key, entry })
        const base = TASK_WORKER.exec(source)?.[1]
        if (base !== undefined && !names.has(base)) {
            throw new Error(
                `prerender: ${source} is a worker script that no entry in src/browser-tasks.ts declares, so it would ship with no CSP. Add it to its task's workers: { ${camel(base)}: { wasm: false } }.`
            )
        }
    }
}

/** The app's own `_headers` (none: empty), with no CSP of its own. */
async function readAppHeaders(file: string): Promise<string> {
    let text: string
    try {
        text = await readFile(file, 'utf8')
    } catch {
        return ''
    }
    checkAppHeaders(text)
    return text
}

interface WorkerModule {
    readonly default: {
        fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>
    }
}

function isWorkerModule(value: unknown): value is WorkerModule {
    const fetch = (value as { default?: { fetch?: unknown } } | null)?.default
        ?.fetch
    return typeof fetch === 'function'
}

export async function prerender({ appDir }: { appDir: string }): Promise<void> {
    const CLIENT_DIR = resolve(appDir, 'dist/client')
    const HEADERS_FILE = resolve(CLIENT_DIR, '_headers')
    const PRERENDER_DIR = resolve(appDir, 'dist/prerender')
    const SERVER_ENTRY = resolve(PRERENDER_DIR, 'server/server.js')
    const routes = await loadRoutes(appDir)
    // The same table the Worker's SSR pages use (kit defaults without it).
    const security = await loadSecurity(appDir)
    const loaded: unknown = await import(pathToFileURL(SERVER_ENTRY).href)
    if (!isWorkerModule(loaded)) {
        throw new Error(`${SERVER_ENTRY} has no default { fetch } export`)
    }
    const worker = loaded.default
    const pending: Promise<unknown>[] = []
    const ctx = {
        waitUntil: (promise: Promise<unknown>) => pending.push(promise),
    }
    const deployed = await readManifest(CLIENT_DIR)
    const renames = assetMap(
        await readManifest(resolve(PRERENDER_DIR, 'client')),
        deployed
    )
    const taskWorkers = await loadTaskWorkers(appDir)
    checkUndeclaredWorkers({
        manifest: deployed,
        declared: taskWorkers.keys(),
    })
    // The app's own rules (Vite copied `public/_headers`), kept after the kit's.
    const appHeaders = await readAppHeaders(HEADERS_FILE)

    const headerBlock = (
        path: string,
        headers: Readonly<Record<string, string>>
    ) =>
        [path, ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`)].join(
            '\n'
        )

    const headerBlocks: string[] = [
        headerBlock('/*', BASE_HEADERS),
        // Vite's hashed output only: a new build gets new names.
        headerBlock('/assets/*', IMMUTABLE_ASSET_HEADERS),
        // Written by `ui-kit seo-files` (the next build step).
        headerBlock('/sitemap.xml', SEO_FILE_HEADERS),
        headerBlock('/robots.txt', SEO_FILE_HEADERS),
    ]
    for (const [name, worker] of taskWorkers) {
        headerBlocks.push(
            headerBlock(`/${workerScript({ manifest: deployed, name })}`, {
                'Content-Security-Policy': workerScriptPolicy({
                    security,
                    wasm: worker.wasm,
                }),
            })
        )
    }

    for (const path of prerenderedPathsOf(routes)) {
        const response = await worker.fetch(
            new Request(`https://prerender.invalid${path}`, {
                headers: { accept: 'text/html' },
            }),
            {},
            ctx
        )
        if (response.status !== 200) {
            throw new Error(`prerender ${path}: status ${response.status}`)
        }
        let html = await response.text()
        for (const [from, to] of renames)
            html = html.replaceAll(`/${from}`, `/${to}`)
        await checkAssets(CLIENT_DIR, path, html)
        const csp = contentSecurityPolicy({
            policy: {
                _tag: 'Hashes',
                scriptHashes: await scriptHashes(html),
            },
            security,
        })
        const file = resolve(CLIENT_DIR, prerenderedFile(path))
        await writeFile(file, html, 'utf8')
        headerBlocks.push(`${path}\n  Content-Security-Policy: ${csp}`)
        console.log(`prerendered ${path} -> ${file}`)
    }
    await Promise.all(pending)

    const headers =
        headerBlocks.join('\n') +
        '\n' +
        (appHeaders.trim() === '' ? '' : appHeaders.replace(/\n*$/, '\n'))
    checkHeadersLimits({ text: headers, file: 'dist/client/_headers' })
    await writeFile(HEADERS_FILE, headers, 'utf8')
    // The manifest is build metadata, not a public asset.
    await rm(resolve(CLIENT_DIR, '.vite'), { recursive: true, force: true })
    console.log(`wrote ${HEADERS_FILE}`)
}
