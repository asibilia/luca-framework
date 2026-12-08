import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import type {
    BrowserTaskSpec,
    BrowserTaskWorker,
} from '../logic/browser-tasks.ts'
import type { SiteHead } from '../logic/head.ts'
import type { ResourcesDecl } from '../logic/resources.ts'
import type { RouteTable } from '../logic/route-table.ts'
import {
    DEFAULT_SECURITY,
    defineSecurity,
    type SecuritySpec,
    type SecurityTable,
} from '../logic/security.ts'
import type { SitemapProviders } from '../logic/seo.ts'

/**
 * The app's tables, loaded by the `ui-kit` command (under Bun) from their
 * fixed places in a layer-first app: `src/routes.ts` (`routes`),
 * `src/site.ts` (`siteHead`), `src/sitemap-sources.ts` (`sitemapSources`),
 * `src/resources.ts` (`resources`), and the optional `src/security.ts`
 * (`security`) and `src/browser-tasks.ts` (`browserTasks`). Pure data modules: loading them
 * runs no page, island or server code (pages are thunks).
 */

async function load(appDir: string, path: string): Promise<unknown> {
    return import(pathToFileURL(resolve(appDir, path)).href)
}

function exportOf<T>(mod: unknown, name: string, path: string): T {
    if (typeof mod !== 'object' || mod === null || !(name in mod)) {
        throw new Error(`${path} has no \`${name}\` export`)
    }
    // The app's table module: its shape is the kit's type (checked by tsc in the app).
    return Reflect.get(mod, name) as T
}

export async function loadRoutes(appDir: string): Promise<RouteTable> {
    return exportOf(
        await load(appDir, 'src/routes.ts'),
        'routes',
        'src/routes.ts'
    )
}

export async function loadResources(appDir: string): Promise<ResourcesDecl> {
    return exportOf(
        await load(appDir, 'src/resources.ts'),
        'resources',
        'src/resources.ts'
    )
}

const SECURITY_FILE = 'src/security.ts'

/** The security table in a loaded `src/security.ts`, checked by `defineSecurity`. */
function securityOf(mod: unknown): SecurityTable {
    return defineSecurity(
        exportOf<SecuritySpec>(mod, 'security', SECURITY_FILE)
    )
}

/**
 * The app's security table (`src/security.ts`, `security`), checked by
 * `defineSecurity`; the kit defaults when the app has no such file.
 */
export async function loadSecurity(appDir: string): Promise<SecurityTable> {
    if (!existsSync(resolve(appDir, SECURITY_FILE))) return DEFAULT_SECURITY
    return securityOf(await load(appDir, SECURITY_FILE))
}

const loadModuleSync = createRequire(import.meta.url)

/**
 * {@link loadSecurity} for a synchronous caller (`ui-kit check`): the same
 * export, the same `defineSecurity` check and the same defaults.
 */
export function loadSecuritySync(appDir: string): SecurityTable {
    const path = resolve(appDir, SECURITY_FILE)
    if (!existsSync(path)) return DEFAULT_SECURITY
    return securityOf(loadModuleSync(path))
}

/**
 * The workers the app's browser-task table (`src/browser-tasks.ts`,
 * `browserTasks`) declares, by worker name (a worker two tasks share
 * compiles WebAssembly if either says so); none without the file.
 */
export async function loadTaskWorkers(
    appDir: string
): Promise<ReadonlyMap<string, BrowserTaskWorker>> {
    const workers = new Map<string, BrowserTaskWorker>()
    if (!existsSync(resolve(appDir, 'src/browser-tasks.ts'))) return workers
    const table = exportOf<Readonly<Record<string, BrowserTaskSpec>>>(
        await load(appDir, 'src/browser-tasks.ts'),
        'browserTasks',
        'src/browser-tasks.ts'
    )
    for (const spec of Object.values(table)) {
        for (const [name, worker] of Object.entries(spec.workers ?? {})) {
            workers.set(name, {
                wasm: worker.wasm || (workers.get(name)?.wasm ?? false),
            })
        }
    }
    return workers
}

export async function loadSeoTables(appDir: string): Promise<{
    readonly routes: RouteTable
    readonly siteHead: SiteHead
    readonly sitemapSources: SitemapProviders<RouteTable>
}> {
    return {
        routes: await loadRoutes(appDir),
        siteHead: exportOf(
            await load(appDir, 'src/site.ts'),
            'siteHead',
            'src/site.ts'
        ),
        sitemapSources: exportOf(
            await load(appDir, 'src/sitemap-sources.ts'),
            'sitemapSources',
            'src/sitemap-sources.ts'
        ),
    }
}
