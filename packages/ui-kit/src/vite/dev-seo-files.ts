import type { Plugin } from 'vite'

import { SEO_FILES } from '../build/seo-files.ts'

/**
 * Dev only: answers `/sitemap.xml` and `/robots.txt` from the route table
 * (`seoFiles`, loaded through Vite's SSR module graph so edits to
 * `routes.ts` show up without a restart), the same bodies the build writes.
 */
export function devSeoFiles(tables: {
    readonly routes: string
    readonly site: string
    readonly sitemapSources: string
}): Plugin {
    return {
        name: 'ui-kit:dev-seo-files',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const file = SEO_FILES[(req.url ?? '').split('?')[0] ?? '']
                if (!file) return next()
                const load = async () => {
                    const [kit, routes, site, sources] = await Promise.all([
                        server.ssrLoadModule(
                            new URL('../build/seo-files', import.meta.url)
                                .pathname +
                                (import.meta.url.endsWith('.ts')
                                    ? '.ts'
                                    : '.js')
                        ),
                        server.ssrLoadModule(tables.routes),
                        server.ssrLoadModule(tables.site),
                        server.ssrLoadModule(tables.sitemapSources),
                    ])
                    const files = await kit.seoFiles({
                        routes: routes.routes,
                        siteHead: site.siteHead,
                        sitemapSources: sources.sitemapSources,
                    })
                    res.setHeader('Content-Type', file.type)
                    res.setHeader('Cache-Control', 'no-store')
                    res.end(files[file.key])
                }
                load().catch(next)
            })
        },
    }
}
