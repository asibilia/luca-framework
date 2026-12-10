import {
    decodeSearch,
    hrefFor,
    matchRoute,
    prerenderedPathsOf,
    routeEntryFor,
    routePathsOf,
    searchParam,
} from '@alecsibilia/ui-kit/logic'
import { story } from '@alecsibilia/ui-kit/test'
import { signInLocation } from '@alecsibilia/ui-kit/worker'
import { describe, expect, it } from 'bun:test'

import { formatClock, formatCount } from './format.model.ts'
import {
    planTabs,
    planTabView,
    type PlanDetailRoute,
} from './plan-detail.model.ts'
import { isHelpOpen, Modal } from './planner-help-modal.model.ts'
import {
    accountLinks,
    demoChipTabs,
    demoSectionTabs,
    initRouteModel,
    navItems,
    phoneTabItems,
    routeBadgeLabel,
    signInHref,
    to,
    updateRoute,
    urlChanged,
} from './shell.model.ts'

import { routeAuth, routes } from '../routes.ts'

const PATHS = routePathsOf(routes)
const init = (url: string) => initRouteModel(PATHS, routeAuth, url)

describe('route table (routes.ts) and the kit matcher', () => {
    it('lists paths, render modes, auth and a NotFound route', () => {
        expect(PATHS.PlanDetail).toEqual({
            path: '/plans/:planId',
            search: {
                tab: {
                    kind: 'oneOf',
                    values: ['gear', 'stats'],
                    fallback: 'gear',
                },
            },
            auth: 'public',
            render: 'ssr',
            ssr: 'whole',
            navigation: 'client',
            section: 'app',
            speculate: 'prefetch',
            presence: true,
        })
        // Auth-only routes are never speculated, whatever they say; presence is opt-in.
        expect(PATHS.Account.speculate).toBe('none')
        expect(PATHS.Account.presence).toBe(false)
        // Named sections: account pages are their own section; a prerendered page has none.
        expect([PATHS.Account.section, PATHS.SignIn.section]).toEqual([
            'account',
            'account',
        ])
        expect([
            PATHS.Architecture.navigation,
            PATHS.Architecture.section,
        ]).toEqual(['document', null])
        expect(PATHS.Architecture.speculate).toBe('prerender')
        expect(routeEntryFor({ table: routes, url: '/sign-in' }).ssr).toBe(
            'whole'
        )
        expect(PATHS.Account.auth).toBe('required')
        expect(prerenderedPathsOf(routes)).toEqual(['/architecture'])
        expect(routes.NotFound.path).toBeNull()
        expect(
            routeEntryFor({ table: routes, url: '/architecture/' }).render
        ).toBe('prerender')
        expect(routeEntryFor({ table: routes, url: '/nope' }).tag).toBe(
            'NotFound'
        )
        expect(routeEntryFor({ table: routes, url: '/nope' }).path).toBeNull()
    })

    it('routeEntryFor gives the Worker the entry, tag, auth and decoded params', () => {
        const hit = routeEntryFor({
            table: routes,
            url: 'https://x.test/plans/voltar-main?tab=stats&junk=1',
        })
        expect(hit.tag).toBe('PlanDetail')
        expect(hit.render).toBe('ssr')
        expect(hit.route).toEqual({
            _tag: 'PlanDetail',
            params: { planId: 'voltar-main' },
            search: { tab: 'stats' },
        })
        expect(routeEntryFor({ table: routes, url: '/account' }).auth).toBe(
            'required'
        )
        expect(
            routeEntryFor({ table: routes, url: '/sign-in?next=%2Faccount' })
                .route
        ).toEqual({
            _tag: 'SignIn',
            params: {},
            search: { next: '/account' },
        })
    })

    it('decodes path params (percent-decoded, one segment) and search params with fallbacks', () => {
        expect(
            matchRoute({ table: PATHS, url: '/plans/a%20b' }).params
        ).toEqual({
            planId: 'a b',
        })
        expect(
            matchRoute({ table: PATHS, url: '/plans/voltar-main?tab=nope' })
                .search
        ).toEqual({ tab: 'gear' })
        expect(
            matchRoute({ table: PATHS, url: '/plans/voltar-main/' }).search
        ).toEqual({
            tab: 'gear',
        })
        // Bad percent-encoding, extra segments or an empty param: not this route
        expect(matchRoute({ table: PATHS, url: '/plans/%E0%A4%A' })._tag).toBe(
            'NotFound'
        )
        expect(matchRoute({ table: PATHS, url: '/plans/a/b' })._tag).toBe(
            'NotFound'
        )
        expect(matchRoute({ table: PATHS, url: '/plans/' })._tag).toBe(
            'NotFound'
        )
        expect(matchRoute({ table: PATHS, url: '/plans/a%2Fb' })._tag).toBe(
            'NotFound'
        )
        const spec = {
            page: searchParam.int({ fallback: 1, min: 1, max: 50 }),
            q: searchParam.text({ fallback: '', maxLength: 5 }),
        }
        expect(
            decodeSearch({ spec, query: 'page=3&q=%20hello%20world' })
        ).toEqual({
            page: 3,
            q: 'hello',
        })
        expect(decodeSearch({ spec, query: 'page=0' })).toEqual({
            page: 1,
            q: '',
        })
        expect(decodeSearch({ spec, query: 'page=2.5' })).toEqual({
            page: 1,
            q: '',
        })
    })

    it('builds hrefs from route data (fallback search omitted) and round-trips', () => {
        expect(
            hrefFor({
                table: PATHS,
                route: to.planDetail('voltar-main', 'gear'),
            })
        ).toBe('/plans/voltar-main')
        expect(
            hrefFor({ table: PATHS, route: to.planDetail('a b/c', 'stats') })
        ).toBe('/plans/a%20b%2Fc?tab=stats')
        expect(
            matchRoute({
                table: PATHS,
                url: hrefFor({
                    table: PATHS,
                    route: to.planDetail('a b/c', 'stats'),
                }),
            })._tag
        ).toBe('NotFound')
        const route = to.planDetail('a b', 'stats')
        expect(
            matchRoute({ table: PATHS, url: hrefFor({ table: PATHS, route }) })
        ).toEqual(route)
        expect(
            hrefFor({ table: PATHS, route: to.signIn('/plans/x?tab=stats') })
        ).toBe('/sign-in?next=%2Fplans%2Fx%3Ftab%3Dstats')
    })
})

describe('route.model (navigation is a Message, params are data)', () => {
    it('seeds the route from the request / page URL; unknown paths are NotFound', () => {
        expect(init('/').route).toEqual({
            _tag: 'LiveDemo',
            params: {},
            search: {},
        })
        expect(init('/architecture/').route._tag).toBe('Architecture')
        expect(init('/architecture?step=2').route._tag).toBe('Architecture')
        expect(init('/plans/voltar-main?tab=stats').route).toEqual(
            to.planDetail('voltar-main', 'stats')
        )
        expect(init('/nope').route._tag).toBe('NotFound')
        expect(routeBadgeLabel(init('/nope'))).toBe('Route: not found')
        expect(routeBadgeLabel(init('/plans/voltar-main?tab=stats'))).toBe(
            'Route: /plans/voltar-main?tab=stats'
        )
    })

    it('Navigated switches the route and returns the kit Navigate Command once; same URL is a no-op', () => {
        story(updateRoute, init('/'))
            .send({ _tag: 'Navigated', to: to.architecture() })
            .expectModel((m) => expect(m.route._tag).toBe('Architecture'))
            .expectCommands([{ _tag: 'Navigate', href: '/architecture' }])
            .send({ _tag: 'Navigated', to: to.architecture() })
            .expectCommands([])
            .send({
                _tag: 'Navigated',
                to: to.planDetail('voltar-main', 'stats'),
            })
            .expectModel((m) =>
                expect(m.route).toEqual(to.planDetail('voltar-main', 'stats'))
            )
            .expectCommands([
                { _tag: 'Navigate', href: '/plans/voltar-main?tab=stats' },
            ])
            // New search params of the same route are a navigation too
            .send({
                _tag: 'Navigated',
                to: to.planDetail('voltar-main', 'gear'),
            })
            .expectCommands([{ _tag: 'Navigate', href: '/plans/voltar-main' }])
    })

    it('navigates from NotFound back to a page', () => {
        story(updateRoute, init('/missing'))
            .send({ _tag: 'Navigated', to: to.liveDemo() })
            .expectModel((m) => expect(m.route._tag).toBe('LiveDemo'))
            .expectCommands([{ _tag: 'Navigate', href: '/' }])
    })

    it('UrlChanged (Back / Forward, or a Navigate from another model) updates the route without a Command', () => {
        story(updateRoute, init('/plans/voltar-main?tab=stats'))
            .send(urlChanged('/plans/voltar-main'))
            .expectModel((m) =>
                expect(m.route).toEqual(to.planDetail('voltar-main', 'gear'))
            )
            .expectCommands([])
            .send(urlChanged('/account'))
            .expectModel((m) => expect(m.route._tag).toBe('Account'))
            .expectCommands([])
        // The echo of the route model's own Navigate changes nothing
        const s = story(updateRoute, init('/')).send({
            _tag: 'Navigated',
            to: to.architecture(),
        })
        const before = s.model()
        expect(s.send(urlChanged('/architecture')).model()).toBe(before)
    })

    it('nav selectors mark the active link (any params of its route) and keep stable ids', () => {
        const demo = navItems(init('/'))
        expect(demo.map((i) => [i.id, i.href, i.active])).toEqual([
            ['LiveDemo', '/', 'Active'],
            ['PlanDetail', '/plans/voltar-main', 'Inactive'],
            ['Architecture', '/architecture', 'Inactive'],
            ['Account', '/account', 'Inactive'],
        ])
        const plan = navItems(init('/plans/other?tab=stats'))
        expect(plan.map((i) => i.active)).toEqual([
            'Inactive',
            'Active',
            'Inactive',
            'Inactive',
        ])
        expect(
            navItems(init('/nope')).every((i) => i.active === 'Inactive')
        ).toBe(true)
    })

    it('sign-in links come back to the current page', () => {
        expect(signInHref(init('/plans/x?tab=stats'))).toBe(
            '/sign-in?next=%2Fplans%2Fx%3Ftab%3Dstats'
        )
        expect(signInHref(init('/nope'))).toBe('/sign-in?next=%2Faccount')
    })
})

describe('plan-detail selectors (tabs are URLs)', () => {
    const route = init('/plans/voltar-main?tab=stats').route as PlanDetailRoute
    it('builds one link per tab with the active one marked', () => {
        expect(
            planTabs(route, PATHS).map((t) => [t.id, t.href, t.active])
        ).toEqual([
            ['gear', '/plans/voltar-main', 'Inactive'],
            ['stats', '/plans/voltar-main?tab=stats', 'Active'],
        ])
        expect(planTabView(route)).toEqual({ _tag: 'Stats' })
        expect(
            planTabView(init('/plans/voltar-main').route as PlanDetailRoute)
        ).toEqual({ _tag: 'Gear' })
    })
})

describe('host-independent formatting selectors', () => {
    it('formats clocks in UTC and counts in en-US whatever the host locale / zone', () => {
        expect(formatClock(Date.UTC(2026, 0, 1, 0, 5, 7))).toBe('00:05:07 UTC')
        expect(formatClock(Date.UTC(2026, 6, 1, 23, 59, 59))).toBe(
            '23:59:59 UTC'
        )
        expect(formatCount(1234567)).toBe('1,234,567')
    })

    it('help dialog open selector', () => {
        expect(isHelpOpen(Modal.Open)).toBe(true)
        expect(isHelpOpen(Modal.Closed)).toBe(false)
    })
})

describe('shell init (Elm init with Commands)', () => {
    it("defers the nav's personal viewer query on prerendered pages until hydration; SSR pages read it at once", async () => {
        const { initRoute } = await import('./shell.model.ts')
        const [arch, cmds] = initRoute(PATHS, routeAuth, '/architecture')
        expect(arch.viewer).toEqual({ _tag: 'Deferred' })
        expect(cmds).toEqual([{ _tag: 'ReportHydrated' }])
        story(updateRoute, arch)
            .send({ _tag: 'Hydrated' })
            .expectModel((m) => expect(m.viewer).toEqual({ _tag: 'Live' }))
            .expectCommands([])
        expect(initRoute(PATHS, routeAuth, '/')).toEqual([init('/'), []])
        expect(initRoute(PATHS, routeAuth, '/nope')[1]).toEqual([])
    })
})

describe("client-side auth guard (same behaviour as the Worker's redirect)", () => {
    const anonymous = (url: string) =>
        story(updateRoute, init(url)).send({
            _tag: 'ViewerSeen',
            who: 'Anonymous',
        })

    it('Navigated to a protected route while anonymous goes to sign-in, coming back after', () => {
        anonymous('/')
            .send({ _tag: 'Navigated', to: to.account() })
            .expectModel((m) => expect(m.route).toEqual(to.signIn('/account')))
            .expectCommands([
                { _tag: 'Navigate', href: '/sign-in?next=%2Faccount' },
            ])
    })

    it('Back / Forward onto a protected route while anonymous is replaced by sign-in', () => {
        anonymous('/')
            .send(urlChanged('/account'))
            .expectModel((m) => expect(m.route._tag).toBe('SignIn'))
            .expectCommands([
                {
                    _tag: 'Navigate',
                    href: '/sign-in?next=%2Faccount',
                    replace: true,
                },
            ])
    })

    it('unknown viewer (prerendered page before hydration) or signed in: no guard', () => {
        story(updateRoute, init('/'))
            .send({ _tag: 'Navigated', to: to.account() })
            .expectCommands([{ _tag: 'Navigate', href: '/account' }])
    })

    it('signed out (or a read failed Unauthorized) on a protected page: to sign-in', () => {
        story(updateRoute, init('/account'))
            .send({ _tag: 'ViewerSeen', who: 'SignedIn' })
            .expectCommands([])
            .send({ _tag: 'ViewerSeen', who: 'Anonymous' })
            .expectModel((m) => expect(m.route._tag).toBe('SignIn'))
            .expectCommands([
                {
                    _tag: 'Navigate',
                    href: '/sign-in?next=%2Faccount',
                    replace: true,
                },
            ])
    })

    it('signed in on the sign-in page: on to ?next= (local pages only, else /account)', () => {
        story(updateRoute, init('/sign-in?next=%2Fplans%2Fx%3Ftab%3Dstats'))
            .send({ _tag: 'ViewerSeen', who: 'Anonymous' })
            .expectCommands([])
            .send({ _tag: 'ViewerSeen', who: 'SignedIn' })
            .expectModel((m) =>
                expect(m.route).toEqual(to.planDetail('x', 'stats'))
            )
            .expectCommands([
                { _tag: 'Navigate', href: '/plans/x?tab=stats', replace: true },
            ])
        for (const next of [
            '//evil.example/x',
            'https://evil.example',
            '/sign-in',
            '/nope',
            '',
        ]) {
            story(
                updateRoute,
                init(`/sign-in?next=${encodeURIComponent(next)}`)
            )
                .send({ _tag: 'ViewerSeen', who: 'SignedIn' })
                .expectCommands([
                    { _tag: 'Navigate', href: '/account', replace: true },
                ])
        }
    })

    it('routeListens maps the viewer query and Unauthorized account reads to ViewerSeen', async () => {
        const { routeListens } = await import('./shell.model.ts')
        const { messageForOutcome } = await import('@alecsibilia/ui-kit/logic')
        const ev = (queryId: string, outcome: never) => ({
            queryId,
            inputKey: '',
            outcome,
        })
        expect(
            messageForOutcome({
                listens: routeListens,
                event: ev('account/viewer', {
                    _tag: 'Succeeded',
                    value: { _tag: 'Anonymous' },
                } as never),
            })
        ).toEqual({ _tag: 'ViewerSeen', who: 'Anonymous' })
        expect(
            messageForOutcome({
                listens: routeListens,
                event: ev('account/account', {
                    _tag: 'Failed',
                    error: { _tag: 'Unauthorized', message: 'x' },
                } as never),
            })
        ).toEqual({ _tag: 'ViewerSeen', who: 'Anonymous' })
        // Any read failing Unauthorized (not only the account query) means anonymous.
        expect(
            messageForOutcome({
                listens: routeListens,
                event: ev('planner/plan', {
                    _tag: 'Failed',
                    error: { _tag: 'Unauthorized', message: 'x' },
                } as never),
            })
        ).toEqual({ _tag: 'ViewerSeen', who: 'Anonymous' })
        expect(
            messageForOutcome({
                listens: routeListens,
                event: ev('account/viewer', {
                    _tag: 'Succeeded',
                    value: { _tag: 'SignedIn', display_name: 'A' },
                } as never),
            })
        ).toEqual({ _tag: 'ViewerSeen', who: 'SignedIn' })
        expect(
            messageForOutcome({
                listens: routeListens,
                event: ev('planner/plan', {
                    _tag: 'Failed',
                    error: { _tag: 'PlanNotFound', message: 'x' },
                } as never),
            })
        ).toBeUndefined()
    })

    it('the guard reads auth from the table: a public route is never redirected', () => {
        anonymous('/')
            .send({ _tag: 'Navigated', to: to.planDetail('x', 'stats') })
            .expectModel((m) =>
                expect(m.route).toEqual(to.planDetail('x', 'stats'))
            )
            .expectCommands([{ _tag: 'Navigate', href: '/plans/x?tab=stats' }])
    })

    it("the client redirect is the Worker's redirect URL (server parity)", () => {
        const href = (
            anonymous('/').send(urlChanged('/account')).lastCommands()[0] as {
                readonly href: string
            }
        ).href
        expect(href).toBe(
            signInLocation({
                routes,
                signIn: {
                    route: routeAuth.signIn,
                    nextParam: routeAuth.nextParam,
                },
                url: new URL('https://x.test/account'),
            })
        )
    })
})

describe("the account page's navigation selectors", () => {
    const paths = routePathsOf(routes)

    it("the phone tab bar links the demo's pages, the account one active", () => {
        const items = phoneTabItems(paths)
        expect(items.map((item) => item.href)).toEqual([
            '/',
            '/architecture',
            '/plans/voltar-main',
            '/account',
        ])
        expect(
            items.filter((item) => item.active === 'Active').map((i) => i.id)
        ).toEqual(['account'])
    })

    it('the section tabs carry counts, and the "more" links have hints', () => {
        expect(
            demoSectionTabs(paths).flatMap((tab) =>
                tab.count === undefined ? [] : [[tab.id, tab.count]]
            )
        ).toEqual([
            ['gear', 6],
            ['stats', 2],
        ])
        expect(accountLinks(paths).every((link) => link.hint)).toBe(true)
        const unlinked = demoChipTabs(paths).filter((tab) => !tab.href)
        expect(unlinked.map((tab) => [tab.id, tab.count])).toEqual([
            ['trades', 0],
        ])
    })
})
