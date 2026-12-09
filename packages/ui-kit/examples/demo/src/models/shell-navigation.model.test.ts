import { join } from 'node:path'

import {
    routeSection,
    type RouteTable,
    type SectionOf,
} from '@alecsibilia/ui-kit/logic'
import {
    CLIENT_NAV_ACTIVE_ATTR,
    clientNavigationFor,
    inlineJson,
    navigationDecision,
    parseClientNavigationData,
    speculationRulesFor,
} from '@alecsibilia/ui-kit/logic'
import { matchPattern } from '@alecsibilia/ui-kit/logic'
import { withoutIslandScripts } from '@alecsibilia/ui-kit/render'
import { describe, expect, it } from 'bun:test'

import { routes } from '../routes.ts'

/**
 * Page transitions as data from the route table (`packages/ui-kit/docs/ui-kit-page-transitions.md`):
 * speculation rules (layer 1) and which pages get client navigation
 * (layer 2), plus page models across a swap (a browser-build probe).
 */

type Rule = {
    readonly where: { readonly and: readonly unknown[] }
    readonly eagerness: string
}
const patternsOf = (rule: Rule): string[] =>
    (
        rule.where.and[0] as {
            or: Array<{ href_matches: { pathname: string } }>
        }
    ).or.map((m) => m.href_matches.pathname)
const excludedOf = (rule: Rule): string =>
    (rule.where.and[2] as { not: { selector_matches: string } }).not
        .selector_matches

describe('speculation rules from the route table', () => {
    const rules = speculationRulesFor(routes) as {
        prefetch: Rule[]
        prerender: Rule[]
    }

    it('prefetches public pages on hover, prerenders opt-ins, never auth-only pages or /_server', () => {
        const prefetched = rules.prefetch.flatMap(patternsOf)
        expect(prefetched.sort()).toEqual(['/', '/plans/:planId', '/sign-in'])
        expect(rules.prerender.flatMap(patternsOf)).toEqual(['/architecture'])
        expect(JSON.stringify(rules)).not.toContain('/account')
        for (const rule of [...rules.prefetch, ...rules.prerender]) {
            expect(rule.eagerness).toBe('moderate')
            expect(rule.where.and[1]).toEqual({
                not: { href_matches: { pathname: '/_server/*' } },
            })
            expect(excludedOf(rule)).toContain('[data-kit-reload]')
        }
    })

    it("a section's routes are not prefetched by the browser while that section's runtime runs (no double render)", () => {
        const app = rules.prefetch.find((r) =>
            patternsOf(r).includes('/plans/:planId')
        )!
        expect(patternsOf(app).sort()).toEqual(['/', '/plans/:planId'])
        expect(excludedOf(app)).toContain(
            `html[${CLIENT_NAV_ACTIVE_ATTR}="app"] a`
        )
        // From an "app" page, `/sign-in` (section "account") is a full load: the browser still prefetches it.
        const account = rules.prefetch.find((r) =>
            patternsOf(r).includes('/sign-in')
        )!
        expect(patternsOf(account)).toEqual(['/sign-in'])
        expect(excludedOf(account)).toContain(
            `html[${CLIENT_NAV_ACTIVE_ATTR}="account"] a`
        )
        expect(excludedOf(account)).not.toContain(`="app"`)
    })

    it("the inline JSON can't close its script element, and survives the no-JS page filter", () => {
        expect(inlineJson({ a: '</script>' })).toBe('{"a":"\\u003c/script>"}')
        const html = `<head><script type="speculationrules">{}</script><script type="module" src="/e.js"></script></head><body>x</body>`
        expect(withoutIslandScripts(html)).toContain('type="speculationrules"')
        expect(withoutIslandScripts(html)).not.toContain('/e.js')
    })
})

describe('which pages get client navigation (named sections)', () => {
    it("a page in a section lists its section and only that section's routes", () => {
        const app = { section: 'app', client: ['/', '/plans/:planId'] }
        expect(clientNavigationFor({ table: routes, url: '/' })).toEqual(app)
        expect(
            clientNavigationFor({
                table: routes,
                url: '/plans/voltar-main?tab=stats',
            })
        ).toEqual(app)
        const account = { section: 'account', client: ['/account', '/sign-in'] }
        expect(clientNavigationFor({ table: routes, url: '/account' })).toEqual(
            account
        )
        expect(
            clientNavigationFor({
                table: routes,
                url: '/sign-in?next=%2Faccount',
            })
        ).toEqual(account)
    })

    it('everything else is a plain document (prerendered, 404)', () => {
        for (const url of ['/architecture', '/nope']) {
            expect(clientNavigationFor({ table: routes, url })).toBeUndefined()
        }
    })

    it('a section needs render: ssr; document routes have none', () => {
        expect(
            routeSection({ render: 'ssr', navigation: { client: 'app' } })
        ).toBe('app')
        expect(
            routeSection({ render: 'prerender', navigation: { client: 'app' } })
        ).toBeUndefined()
        expect(
            routeSection({ render: 'ssr', navigation: 'document' })
        ).toBeUndefined()
        expect(routeSection({ render: 'ssr' })).toBeUndefined()
    })

    it('section names are a closed set per app (types)', () => {
        type Sections = SectionOf<typeof routes>
        const ok: Sections[] = ['app', 'account']
        // @ts-expect-error not a section of this app
        const bad: Sections = 'marketing'
        expect([ok, bad]).toBeDefined()
        const table = {
            Home: {
                path: '/',
                render: 'ssr',
                // @ts-expect-error "apps" is not in the declared set
                navigation: { client: 'apps' },
                page: async () => ({ default: () => null }),
            },
            NotFound: {
                path: null,
                render: 'ssr',
                page: async () => ({ default: () => null }),
            },
        } as const satisfies RouteTable<'app'>
        expect(table.Home.path).toBe('/')
    })

    it('the runtime swaps only within its section: elsewhere is a full load', () => {
        const m = (pattern: string, path: string) =>
            matchPattern({ pattern, pathname: path }) !== undefined
        const app = { section: 'app', client: ['/', '/plans/:planId'] }
        const account = { section: 'account', client: ['/account', '/sign-in'] }
        expect(
            navigationDecision({
                here: app,
                finalPath: '/plans/x',
                next: app,
                matches: m,
            })
        ).toEqual({
            swap: true,
        })
        expect(
            navigationDecision({
                here: app,
                finalPath: '/account',
                next: account,
                matches: m,
            })
        ).toEqual({
            swap: false,
            reason: 'outside the section',
        })
        expect(
            navigationDecision({
                here: app,
                finalPath: '/architecture',
                next: undefined,
                matches: m,
            })
        ).toEqual({
            swap: false,
            reason: 'outside the section',
        })
        expect(
            navigationDecision({
                here: app,
                finalPath: '/',
                next: undefined,
                matches: m,
            })
        ).toEqual({
            swap: false,
            reason: 'the page has no client navigation',
        })
        // Same path, but the server now says it is another section (a deploy moved it).
        expect(
            navigationDecision({
                here: app,
                finalPath: '/',
                next: { section: 'marketing', client: ['/'] },
                matches: m,
            })
        ).toEqual({
            swap: false,
            reason: 'another section',
        })
    })

    it('the runtime reads only well-formed data', () => {
        expect(
            parseClientNavigationData('{"section":"app","client":["/"]}')
        ).toEqual({ section: 'app', client: ['/'] })
        for (const bad of [
            null,
            '',
            '{',
            '{"client":["/"]}',
            '{"section":"","client":["/"]}',
            '{"section":"app","client":"/"}',
            '{"section":"app","client":[1]}',
        ]) {
            expect(parseClientNavigationData(bad)).toBeUndefined()
        }
    })
})

describe('page models across a client navigation (browser build probe)', () => {
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(import.meta.dir, 'shell-navigation.model.probe.ts'),
        ],
        { cwd: join(import.meta.dir, '..'), stdout: 'pipe', stderr: 'pipe' }
    )
    const stderr = new TextDecoder().decode(proc.stderr)
    const out = JSON.parse(
        new TextDecoder().decode(proc.stdout) || '{}'
    ) as Record<string, Record<string, unknown>>

    it("runs under Solid's browser build", () => {
        expect(stderr).toBe('')
        expect(out.build as unknown).toBe('client')
    })

    it("the swap disposes page models that aren't persist (their subscriptions stop) and keeps persisted ones running", () => {
        expect(out.page1).toEqual({
            draftTicks: true,
            plainTicks: true,
            draftEdits: 1,
        })
        expect(out.afterSwap).toEqual({
            plainStopped: true,
            draftRunning: true,
            plainForgotten: true,
            draftKept: true,
        })
    })

    it("the next page's islands see a persisted model's init during their pass, then its live state (one update)", () => {
        expect(out.duringPass).toEqual({
            maskedIsInit: true,
            liveUntouched: true,
            sameSend: true,
            freshPlain: true,
        })
        expect(out.afterPass).toEqual({ maskedIsLive: true, renders: [0, 1] })
    })

    it('a persisted model is scoped to its section: a page of another section disposes it', () => {
        expect(out.acrossSections).toEqual({
            section: 'account',
            draftStopped: true,
            draftForgotten: true,
        })
    })
})
