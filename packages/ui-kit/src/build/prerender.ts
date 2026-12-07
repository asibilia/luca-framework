import { access, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { loadRoutes, loadSecurity } from './app-modules.ts'

import { prerenderedPathsOf } from '../logic/route-table.ts'
import {
    BASE_HEADERS,
    contentSecurityPolicy,
    IMMUTABLE_ASSET_HEADERS,
    prerenderedFile,
    SEO_FILE_HEADERS,
    scriptHashes,
} from '../worker/security.ts'

/**
 * `ui-kit prerender` (a build step, after `vite build`): runs the prerender
 * build (`UI_KIT_BUILD=prerender vite build`, the cli does it first), then
 * renders the pages whose render mode is `prerender` through that build's
 * Worker (`dist/prerender/server/server.js`; the deployed Worker stubs those
 * pages out) into the deployed client assets, and writes
 * `dist/client/_headers`: each page's CSP (its inline scripts' SHA-256
 * hashes, and the app's `src/security.ts` options), the headers every asset carries, and a year's `immutable`
 * caching for the hashed `/assets/*`.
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
    { readonly file?: string; readonly css?: readonly string[] }
>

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
    const renames = assetMap(
        await readManifest(resolve(PRERENDER_DIR, 'client')),
        await readManifest(CLIENT_DIR)
    )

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

    await writeFile(
        resolve(CLIENT_DIR, '_headers'),
        headerBlocks.join('\n') + '\n',
        'utf8'
    )
    // The manifest is build metadata, not a public asset.
    await rm(resolve(CLIENT_DIR, '.vite'), { recursive: true, force: true })
    console.log(`wrote ${resolve(CLIENT_DIR, '_headers')}`)
}
