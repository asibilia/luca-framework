import type { SiteHead } from '../logic/head.ts'
import type { RouteTable } from '../logic/route-table.ts'
import {
    robotsTxt,
    sitemapPlan,
    sitemapXml,
    type SitemapProviders,
} from '../logic/seo.ts'

/**
 * `sitemap.xml` and `robots.txt` from the route table (`ui-kit seo-files`
 * writes them into the build; the dev server answers them the same way):
 *
 * - `sitemap.xml`: every public, indexable route (no `auth: "required"`,
 *   no `robots: "noindex"` head), static paths plus param routes through
 *   the app's `sitemap-sources.ts`; absolute URLs on the site origin.
 * - `robots.txt`: allows all but `/_server/` and the auth-only pages, and
 *   names the sitemap.
 */
export async function seoFiles<T extends RouteTable>({
    routes,
    siteHead,
    sitemapSources,
}: {
    routes: T
    siteHead: SiteHead
    sitemapSources: SitemapProviders<T>
}): Promise<{
    readonly sitemap: string
    readonly robots: string
    readonly skipped: readonly string[]
}> {
    const plan = await sitemapPlan({
        table: routes,
        site: siteHead,
        providers: sitemapSources,
    })
    return {
        sitemap: sitemapXml(plan.urls),
        robots: robotsTxt({ table: routes, site: siteHead }),
        skipped: plan.skipped,
    }
}

/** The files `seoFiles` writes and the dev server answers, with their content types. */
export const SEO_FILES: Readonly<
    Record<
        string,
        { readonly key: 'sitemap' | 'robots'; readonly type: string }
    >
> = {
    '/sitemap.xml': { key: 'sitemap', type: 'application/xml; charset=utf-8' },
    '/robots.txt': { key: 'robots', type: 'text/plain; charset=utf-8' },
}
