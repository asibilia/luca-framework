import { describe, expect, it } from 'bun:test'

import { seoFiles } from './seo-files.ts'

import { routes, siteHead } from '../../testing/worker-fixture-app.ts'

describe('ui-kit seo-files', () => {
    it('writes sitemap.xml and robots.txt from the route table and reports param routes without a provider', async () => {
        const files = await seoFiles({ routes, siteHead, sitemapSources: {} })
        expect(files.sitemap).toContain(
            '<url><loc>https://fixture.example/docs</loc></url>'
        )
        expect(files.sitemap).not.toContain('/account')
        expect(files.robots).toContain('Disallow: /account\n')
        expect(files.skipped).toEqual(['Plan'])
    })
})
