/**
 * `sitemap.xml` and `robots.txt` from the route table. Pure: the build
 * (`scripts/seo-files.ts`, written into the static assets) and the dev
 * server produce the same files from the same table.
 *
 * Which URLs go in the sitemap:
 * - every public route with a static path (`/`, `/architecture`), in table order;
 * - every public route with params, once per params set its provider
 *   returns (`/plans/:planId` → `{ planId: "voltar-main" }`). A param
 *   route without a provider is left out (and listed in `skipped`);
 * - never: `auth: "required"` routes, `NotFound`, and routes whose head
 *   says `robots: "noindex"` (or `nofollow` with noindex).
 *
 * `robots.txt` allows everything but the server-function endpoint and the
 * `auth: "required"` pages, and names the sitemap. (Disallow is not
 * noindex: those pages also say `noindex` in their head where it matters.)
 *
 * @example
 * ```ts
 * const plan = await sitemapPlan({ table: routes, site, providers: { PlanDetail: async () => [{ planId: "voltar-main" }] } });
 * sitemapXml(plan.urls);
 * robotsTxt({ table: routes, site });
 * ```
 */
import {
    absoluteUrl,
    fillPath,
    resolveRouteHead,
    type SiteHead,
} from './head.ts'
import { normalizePathname } from './path.ts'
import type { RouteTable } from './route-table.ts'

/** Params sets for one param route, read at build time (a list, a D1 export, an API). */
export type SitemapProvider = () => Promise<
    readonly Readonly<Record<string, string>>[]
>

/** Providers by route tag, for routes with `:params`. */
export type SitemapProviders<T> = {
    readonly [K in keyof T & string]?: SitemapProvider
}

export interface SitemapPlan {
    /** Absolute URLs, in table order, without duplicates. */
    readonly urls: readonly string[]
    /** Public param routes with no provider (they have no URLs to list). */
    readonly skipped: readonly string[]
}

const hasParams = (path: string): boolean => path.includes(':')

/**
 * The sitemap's URLs for a route table.
 *
 * @param table - the app's route table
 * @param site - the site head (its `origin` makes the URLs absolute)
 * @param providers - params lists for param routes
 */
export async function sitemapPlan<T extends RouteTable>({
    table,
    site,
    providers,
}: {
    readonly table: T
    readonly site: SiteHead
    readonly providers: SitemapProviders<T>
}): Promise<SitemapPlan> {
    const urls: string[] = []
    const skipped: string[] = []
    for (const [tag, entry] of Object.entries(table)) {
        if (entry.path === null || entry.auth === 'required') continue
        const path = normalizePathname(entry.path)
        const listed = (params: Readonly<Record<string, string>>): boolean => {
            const head = resolveRouteHead({
                head: entry.head,
                route: { params, search: {} },
                site,
            })
            return head.robots === undefined || !head.robots.includes('noindex')
        }
        if (!hasParams(path)) {
            if (listed({}))
                urls.push(absoluteUrl({ origin: site.origin, pathOrUrl: path }))
            continue
        }
        const provider = (
            providers as Readonly<Record<string, SitemapProvider | undefined>>
        )[tag]
        if (!provider) {
            skipped.push(tag)
            continue
        }
        for (const params of await provider()) {
            if (listed(params))
                urls.push(
                    absoluteUrl({
                        origin: site.origin,
                        pathOrUrl: fillPath({ pattern: path, params }),
                    })
                )
        }
    }
    return { urls: [...new Set(urls)], skipped }
}

const xmlEscape = (text: string): string =>
    text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')

/** Google reads up to 50,000 URLs (and 50 MB) per sitemap file. */
export const SITEMAP_MAX_URLS = 50_000

/**
 * A `urlset` sitemap. No `priority` / `changefreq` (Google ignores them)
 * and no `lastmod` (only useful when it is accurate per URL).
 */
export function sitemapXml(urls: readonly string[]): string {
    if (urls.length > SITEMAP_MAX_URLS) {
        throw new Error(
            `sitemap: ${urls.length} URLs is over the ${SITEMAP_MAX_URLS} per-file limit; split it with a sitemap index`
        )
    }
    const body = urls
        .map((url) => `  <url><loc>${xmlEscape(url)}</loc></url>`)
        .join('\n')
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
}

/** Where the sitemap lives (a static asset at the site root). */
export const SITEMAP_PATH = '/sitemap.xml'

/**
 * `robots.txt`: everything allowed but `disallow` (the server-function
 * endpoint by default) and the table's `auth: "required"` pages; names the
 * sitemap by absolute URL.
 */
export function robotsTxt({
    table,
    site,
    disallow = ['/_server/'],
}: {
    readonly table: RouteTable
    readonly site: SiteHead
    readonly disallow?: readonly string[]
}): string {
    const authPaths = Object.values(table)
        .filter((entry) => entry.path !== null && entry.auth === 'required')
        .map((entry) => normalizePathname(entry.path as string))
    const lines = [
        'User-agent: *',
        ...[...disallow, ...authPaths].map((path) => `Disallow: ${path}`),
        'Allow: /',
    ]
    return `${lines.join('\n')}\n\nSitemap: ${absoluteUrl({ origin: site.origin, pathOrUrl: SITEMAP_PATH })}\n`
}
