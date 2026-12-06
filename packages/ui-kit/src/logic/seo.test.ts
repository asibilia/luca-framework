import { describe, expect, it } from 'bun:test'

import { robotsTxt, sitemapPlan, sitemapXml } from './seo.ts'

import { routes, siteHead } from '../../testing/worker-fixture-app.ts'

describe('sitemap.xml and robots.txt from the route table', () => {
    it('lists public, indexable routes (no auth-only, no noindex); param routes through providers; absolute URLs', async () => {
        const result = await sitemapPlan({
            table: routes,
            site: siteHead,
            providers: {
                Plan: async () => [{ planId: 'voltar-main' }],
            },
        })
        expect(result.urls).toEqual([
            'https://fixture.example/',
            'https://fixture.example/docs',
            'https://fixture.example/plans/voltar-main',
            'https://fixture.example/live',
        ])
        expect(result.skipped).toEqual([])
    })

    it('a param route with no provider is skipped and reported', async () => {
        const result = await sitemapPlan({
            table: routes,
            site: siteHead,
            providers: {},
        })
        expect(result.skipped).toEqual(['Plan'])
        expect(result.urls).not.toContain(
            'https://fixture.example/plans/voltar-main'
        )
    })

    it('escapes XML and caps a file at 50,000 URLs', () => {
        expect(sitemapXml(['https://x.example/?a=1&b=2'])).toContain(
            '<loc>https://x.example/?a=1&amp;b=2</loc>'
        )
        expect(() =>
            sitemapXml(
                Array.from(
                    { length: 50_001 },
                    (_, i) => `https://x.example/${i}`
                )
            )
        ).toThrow()
    })

    it('robots.txt disallows the server-function endpoint and auth-only pages, and names the sitemap', () => {
        expect(robotsTxt({ table: routes, site: siteHead })).toBe(
            'User-agent: *\nDisallow: /_server/\nDisallow: /account\nAllow: /\n\nSitemap: https://fixture.example/sitemap.xml\n'
        )
    })
})
