import { describe, expect, it } from 'bun:test'

import {
    fillPath,
    headTagsFor,
    resolveRouteHead,
    type HeadTagData,
} from './head.ts'
import type { RouteEntry, RouteTable } from './route-table.ts'

import { routes, siteHead } from '../../testing/worker-fixture-app.ts'

const metaContent = (
    tags: readonly HeadTagData[],
    attr: 'name' | 'property',
    name: string
) => tags.find((t) => t.tag === 'meta' && t.props[attr] === name)?.props.content

describe('head as data', () => {
    it('every public route has a title and a description; a route without a head gets the site defaults', () => {
        for (const [tag, entry] of Object.entries(routes as RouteTable)) {
            const head = resolveRouteHead({
                head: entry.head,
                route: { params: { planId: 'x' }, search: {} },
                site: siteHead,
            })
            expect(head.title.length, tag).toBeGreaterThan(0)
            expect(head.description.length, tag).toBeGreaterThan(0)
        }
        const account: RouteEntry = routes.Account
        expect(
            resolveRouteHead({
                head: account.head,
                route: { params: {}, search: {} },
                site: siteHead,
            })
        ).toEqual({ title: 'Fixture', description: 'A fixture site.' })
    })

    it('turns a spec into title, description, absolute canonical, robots, OG, Twitter and JSON-LD tags', () => {
        const tags = headTagsFor({
            spec: {
                title: 'Home',
                description: 'The home page.',
                jsonLd: [{ '@type': 'WebSite', name: 'Fixture' }],
            },
            site: siteHead,
            path: '/',
        })
        expect(tags.find((t) => t.tag === 'title')?.props.children).toBe(
            'Home · Fixture'
        )
        expect(tags.find((t) => t.key === 'canonical')?.props.href).toBe(
            'https://fixture.example/'
        )
        expect(metaContent(tags, 'name', 'robots')).toBe('index, follow')
        expect(metaContent(tags, 'property', 'og:url')).toBe(
            'https://fixture.example/'
        )
        expect(metaContent(tags, 'property', 'og:image')).toBe(
            'https://fixture.example/card.png'
        )
        expect(metaContent(tags, 'name', 'twitter:card')).toBe(
            'summary_large_image'
        )
        const ld = tags.filter((t) => t.tag === 'script')
        expect(ld.map((t) => [t.key, t.props.type])).toEqual([
            ['jsonld:0', 'application/ld+json'],
        ])
        expect(JSON.parse(ld[0]?.props.children ?? '')).toEqual({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'Fixture',
        })
    })

    it('param routes: the head reads the params; the canonical drops search params', () => {
        const head = resolveRouteHead({
            head: routes.Plan.head,
            route: {
                params: { planId: 'voltar main' },
                search: { tab: 'stats' },
            },
            site: siteHead,
        })
        expect(head.title).toBe('Plan voltar main')
        const path = fillPath({
            pattern: routes.Plan.path,
            params: { planId: 'voltar main' },
        })
        expect(path).toBe('/plans/voltar%20main')
        const tags = headTagsFor({ spec: head, site: siteHead, path })
        expect(tags.find((t) => t.key === 'canonical')?.props.href).toBe(
            'https://fixture.example/plans/voltar%20main'
        )
    })

    it("a page's <Head> (no path) leaves the canonical to the route; noindex and hreflang alternates", () => {
        const tags = headTagsFor({
            spec: {
                title: 'Sign in',
                description: 'd',
                robots: 'noindex',
                alternates: [
                    { hreflang: 'en', href: '/sign-in' },
                    { hreflang: 'x-default', href: '/sign-in' },
                ],
            },
            site: siteHead,
            path: undefined,
        })
        expect(tags.some((t) => t.key === 'canonical')).toBe(false)
        expect(metaContent(tags, 'name', 'robots')).toBe('noindex')
        expect(
            tags
                .filter((t) => t.props.rel === 'alternate')
                .map((t) => [t.key, t.props.href])
        ).toEqual([
            ['alternate:en', 'https://fixture.example/sign-in'],
            ['alternate:x-default', 'https://fixture.example/sign-in'],
        ])
    })
})
