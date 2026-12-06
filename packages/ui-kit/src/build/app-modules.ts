import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { SiteHead } from '../logic/head.ts'
import type { ResourcesDecl } from '../logic/resources.ts'
import type { RouteTable } from '../logic/route-table.ts'
import type { SitemapProviders } from '../logic/seo.ts'

/**
 * The app's tables, loaded by the `ui-kit` command (under Bun) from their
 * fixed places in a layer-first app: `src/routes.ts` (`routes`),
 * `src/site.ts` (`siteHead`), `src/sitemap-sources.ts` (`sitemapSources`)
 * and `src/resources.ts` (`resources`). Pure data modules: loading them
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
