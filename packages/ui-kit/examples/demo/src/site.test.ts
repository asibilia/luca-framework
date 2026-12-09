import {
    headTagsFor,
    resolveRouteHead,
    robotsTxt,
    sitemapPlan,
    type HeadTagData,
    type RouteTable,
} from '@alecsibilia/ui-kit/logic'
import { describe, expect, it } from 'bun:test'

import { routes } from './routes.ts'
import { siteHead } from './site.ts'
import { sitemapSources } from './sitemap-sources.ts'

/*
 * The demo's head, sitemap and robots: its route table's heads through its
 * site defaults (`site.ts`), and its sitemap providers. The kit's head and
 * SEO mechanics are tested in the kit with fixture tables.
 */

const metaContent = (
    tags: readonly HeadTagData[],
    attr: 'name' | 'property',
    name: string
) => tags.find((t) => t.tag === 'meta' && t.props[attr] === name)?.props.content

describe("the demo's heads", () => {
    it('every public route has a title and a description', () => {
        for (const [tag, entry] of Object.entries(routes as RouteTable)) {
            if (entry.auth === 'required') continue
            const head = resolveRouteHead({
                head: entry.head,
                route: { params: { planId: 'x' }, search: {} },
                site: siteHead,
            })
            expect(head.title.length, tag).toBeGreaterThan(0)
            expect(head.description.length, tag).toBeGreaterThan(0)
        }
    })

    it('the live demo page: templated title, absolute canonical and share tags, WebSite JSON-LD', () => {
        const head = resolveRouteHead({
            head: routes.LiveDemo.head,
            route: { params: {}, search: {} },
            site: siteHead,
        })
        const tags = headTagsFor({ spec: head, site: siteHead, path: '/' })
        expect(tags.find((t) => t.tag === 'title')?.props.children).toBe(
            'Live demo: whole-page SSR, Foldkit models and islands · Forever Turbo Spike'
        )
        expect(tags.find((t) => t.key === 'canonical')?.props.href).toBe(
            'https://spike.foreverturbo.com/'
        )
        expect(metaContent(tags, 'name', 'robots')).toBe('index, follow')
        expect(metaContent(tags, 'property', 'og:image')).toBe(
            'https://spike.foreverturbo.com/og-card.png'
        )
        const ld = tags.filter((t) => t.tag === 'script')
        expect(JSON.parse(ld[0]!.props.children!)).toEqual({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'Forever Turbo Spike',
            url: 'https://spike.foreverturbo.com/',
        })
    })

    it('the plan page: the head reads the params; the canonical drops search params', () => {
        const head = resolveRouteHead({
            head: routes.PlanDetail.head,
            route: {
                params: { planId: 'voltar-main' },
                search: { tab: 'stats' },
            },
            site: siteHead,
        })
        expect(head.title).toBe('Gear plan voltar-main')
        const tags = headTagsFor({
            spec: head,
            site: siteHead,
            path: '/plans/voltar-main',
        })
        expect(tags.find((t) => t.key === 'canonical')?.props.href).toBe(
            'https://spike.foreverturbo.com/plans/voltar-main'
        )
    })
})

describe("the demo's sitemap.xml and robots.txt", () => {
    it('lists the public, indexable routes; the plan pages through their provider', async () => {
        const result = await sitemapPlan({
            table: routes,
            site: siteHead,
            providers: sitemapSources,
        })
        expect(result.urls).toEqual([
            'https://spike.foreverturbo.com/',
            'https://spike.foreverturbo.com/architecture',
            'https://spike.foreverturbo.com/plans/voltar-main',
        ])
        expect(result.skipped).toEqual([])
    })

    it('robots.txt disallows the server-function endpoint and the account page, and names the sitemap', () => {
        expect(robotsTxt({ table: routes, site: siteHead })).toBe(
            'User-agent: *\nDisallow: /_server/\nDisallow: /account\nAllow: /\n\nSitemap: https://spike.foreverturbo.com/sitemap.xml\n'
        )
    })
})
