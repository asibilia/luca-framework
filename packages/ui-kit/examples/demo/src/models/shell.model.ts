import {
    afterSignIn as kitAfterSignIn,
    agentActions,
    agentField,
    hrefFor,
    initRouter,
    routerListens,
    routerUrlChanged,
    routePresence,
    signInRouteFor,
    updateRouter,
    Who,
    type NavigateCommand,
    type PathRouteOf,
    type RouterAuth,
    type RouteOf,
    type RouterModel,
    type RouterMsg,
    type RoutePaths,
} from '@alecsibilia/ui-kit/logic'
import type {
    BarChartItem,
    LinkListItem,
    Selection,
    TabBarItem,
    TabItem,
} from '@alecsibilia/ui-kit/ui'

import { isPageRoomKey, pageRoom } from '../live-rooms.ts'
import type { accountQueries } from '../queries/account.queries.ts'
import type { AppRoutes } from '../routes.ts'

/**
 * The shell's route model. Navigation and the client-side auth guard are
 * the kit's (`updateRouter`, driven by the table's `auth: "required"`; see
 * `@alecsibilia/ui-kit/logic` route model): a link sends `Navigated`, Back / Forward
 * and any model's `Navigate` arrive as `UrlChanged`, and who is looking
 * arrives as `ViewerSeen` from the one viewer query named in
 * `routeListens` (plus any read failing `Unauthorized`).
 *
 * The app adds only its own shell state: whether the nav may read the
 * viewer yet (`viewer`, deferred on prerendered pages until hydration),
 * and the nav's links.
 *
 * The route table arrives as `init` flags (`routePathsOf(routes)` and
 * `routeAuth`; plain data): a `.model.ts` cannot import the table at
 * runtime (its lazy page imports reach Solid).
 *
 * SSR: `init` is seeded from the request URL (`currentUrl()`), so a deep
 * link with params renders its own route; hydration reads the same URL.
 */

/** Every route as data: `{ _tag, params, search }`. */
export type Route = RouteOf<AppRoutes>

/** Routes with a path (links and `Navigated` target these). */
export type PathRoute = PathRouteOf<AppRoutes>

/** The table's matching data (`routePathsOf(routes)`). */
export type AppPaths = RoutePaths<AppRoutes>

/** The app's sign-in route config (`routeAuth` in `routes.ts`). */
export type AppAuth = RouterAuth<AppRoutes>

export type RouteTag = Route['_tag']

export type PlanTab = Extract<
    Route,
    { readonly _tag: 'PlanDetail' }
>['search']['tab']

/**
 * Whether the nav may read who is looking (a personal query). A
 * prerendered page is rendered at build time, for nobody: there the nav
 * waits for the browser (`Deferred` until hydration), then reads it.
 */
export type ViewerSlot =
    | { readonly _tag: 'Deferred' }
    | { readonly _tag: 'Live' }

export { Who }

export interface RouteModel extends RouterModel<AppRoutes> {
    readonly viewer: ViewerSlot
}

export type RouteMsg = RouterMsg<AppRoutes> | { readonly _tag: 'Hydrated' }

export type RouteCommand = NavigateCommand | { readonly _tag: 'ReportHydrated' }

/** The plan the demo links to (`/plans/voltar-main`). */
export { DEMO_PLAN_ID } from '../lib/demo-plan.ts'
import { DEMO_PLAN_ID } from '../lib/demo-plan.ts'

/** Route values the app links to (typed: a wrong param or tab is a tsc error). */
export const to = {
    liveDemo: (): PathRoute => ({ _tag: 'LiveDemo', params: {}, search: {} }),
    architecture: (): PathRoute => ({
        _tag: 'Architecture',
        params: {},
        search: {},
    }),
    planDetail: (planId: string, tab: PlanTab): PathRoute => ({
        _tag: 'PlanDetail',
        params: { planId },
        search: { tab },
    }),
    account: (): PathRoute => ({ _tag: 'Account', params: {}, search: {} }),
    signIn: (next: string): PathRoute => ({
        _tag: 'SignIn',
        params: {},
        search: { next },
    }),
} as const

/** Pages an agent may open by name (the ones without params). */
const AGENT_PAGES = {
    LiveDemo: to.liveDemo,
    Architecture: to.architecture,
    Account: to.account,
} as const

/**
 * Navigation for an in-browser agent (draft, behind the site's agent
 * flag; `<AgentActions panel="nav">` in the shell): the same `Navigated`
 * Message a link sends, so the auth guard applies (an anonymous agent
 * asking for `Account` lands on sign-in).
 */
export const navAgent = agentActions<RouteMsg, undefined>()({
    goTo: {
        description:
            'Open a page of this site: LiveDemo (the planner demo), Architecture (how it is built), Account.',
        effect: 'ui',
        input: {
            page: agentField.oneOf({
                values: ['LiveDemo', 'Architecture', 'Account'],
                description: 'Page to open',
            }),
        },
        toMessage: (input) => ({
            _tag: 'Navigated',
            to: AGENT_PAGES[input.page](),
        }),
    },
    openPlan: {
        description:
            'Open a saved gear plan by id (the demo plan is voltar-main) on its gear or stats tab.',
        effect: 'ui',
        input: {
            planId: agentField.text({ description: 'Plan id', maxLength: 80 }),
            tab: agentField.oneOf({
                values: ['gear', 'stats'],
                description: 'Tab to show',
            }),
        },
        toMessage: (input) => ({
            _tag: 'Navigated',
            to: to.planDetail(input.planId, input.tab),
        }),
    },
})

/** The Message for a URL change (Back / Forward, or a `Navigate` from another model). */
export const urlChanged: (url: string) => RouteMsg = routerUrlChanged

export function initRouteModel(
    paths: AppPaths,
    auth: AppAuth,
    url: string
): RouteModel {
    return { ...initRouter({ paths, auth, url }), viewer: { _tag: 'Live' } }
}

/**
 * Elm `init` for the shell. On a prerendered page the nav's viewer slot
 * starts `Deferred` (the build-time HTML is for nobody, and has no
 * bindings to ask with) with one init Command, `ReportHydrated`: init
 * Commands run in the browser after hydration, so it flips the slot to
 * `Live` and the nav's `viewer` query runs there. SSR pages read the
 * viewer per request, so they need nothing.
 */
export function initRoute(
    paths: AppPaths,
    auth: AppAuth,
    url: string
): readonly [RouteModel, readonly RouteCommand[]] {
    const model = initRouteModel(paths, auth, url)
    const prerendered =
        model.route._tag !== 'NotFound' &&
        paths[model.route._tag].render === 'prerender'
    return prerendered
        ? [
              { ...model, viewer: { _tag: 'Deferred' } },
              [{ _tag: 'ReportHydrated' }],
          ]
        : [model, []]
}

/** `Hydrated` is the shell's own; everything else is the kit route model's. */
export function updateRoute(
    model: RouteModel,
    msg: RouteMsg
): readonly [RouteModel, readonly RouteCommand[]] {
    if (msg._tag !== 'Hydrated')
        return updateRouter<AppRoutes, RouteModel>(model, msg)
    return model.viewer._tag === 'Live'
        ? [model, []]
        : [{ ...model, viewer: { _tag: 'Live' } }, []]
}

/** Where to go after signing in (also the no-JS sign-in form's `_next`). */
export function afterSignIn({
    paths,
    auth,
    next,
}: {
    readonly paths: AppPaths
    readonly auth: AppAuth
    readonly next: string
}): PathRoute {
    return kitAfterSignIn({ paths, auth, next })
}

/**
 * The shell hears who is looking from the nav's `viewer` query (and any
 * read failing `Unauthorized`). Delivered client-side after hydration.
 */
export const routeListens = routerListens<AppRoutes, typeof accountQueries>(
    'account'
)({
    query: 'viewer',
    signedIn: (viewer) => viewer._tag === 'SignedIn',
})

// ---------------------------------------------------------------------------
// Selectors for the nav bar (its JSX makes no decisions).
// ---------------------------------------------------------------------------

export interface NavItem {
    readonly id: string
    readonly to: PathRoute
    readonly href: string
    readonly label: string
    readonly badge: string
    readonly active: Selection
    readonly testId: string
}

const NAV_LINKS: ReadonlyArray<Omit<NavItem, 'active' | 'href'>> = [
    {
        id: 'LiveDemo',
        to: to.liveDemo(),
        label: 'Live Demo',
        badge: 'SSR + Islands',
        testId: 'nav-demo',
    },
    {
        id: 'PlanDetail',
        to: to.planDetail(DEMO_PLAN_ID, 'gear'),
        label: 'Plan',
        badge: 'Params',
        testId: 'nav-plan',
    },
    {
        id: 'Architecture',
        to: to.architecture(),
        label: 'Architecture & Code',
        badge: 'Prerendered',
        testId: 'nav-architecture',
    },
    {
        id: 'Account',
        to: to.account(),
        label: 'Account',
        badge: 'Auth',
        testId: 'nav-account',
    },
]

/** Nav links with the active one marked (a link is active for any params of its route). */
export function navItems(model: RouteModel): readonly NavItem[] {
    return NAV_LINKS.map((link) => ({
        ...link,
        href: hrefFor({ table: model.paths, route: link.to }),
        active: link.to._tag === model.route._tag ? 'Active' : 'Inactive',
    }))
}

/** The live demo's URL, for a page's way home (the NotFound page's `LinkButton`). */
export function liveDemoHref(paths: AppPaths): string {
    return hrefFor({ table: paths, route: to.liveDemo() })
}

/** The account page's URL: the `dashed` "Add a device" link goes to its link-a-device form. */
export function accountHref(paths: AppPaths): string {
    return hrefFor({ table: paths, route: to.account() })
}

/** Label of the nav bar's route badge: the current URL. */
export function routeBadgeLabel(model: RouteModel): string {
    const route = model.route
    return route._tag === 'NotFound'
        ? 'Route: not found'
        : `Route: ${hrefFor({ table: model.paths, route })}`
}

/** The sign-in route that comes back to the current page (`/account` from a sign-in or unknown page). */
export function signInRoute(model: RouteModel): PathRoute {
    return signInRouteFor({ model, route: model.route })
}

/** `signInRoute` as a URL (links, the default `Unauthorized` notice). */
export function signInHref(model: RouteModel): string {
    return hrefFor({ table: model.paths, route: signInRoute(model) })
}

/**
 * How the nav bar's right side renders. On an SSR page the server knows
 * who is looking and navigation is a full page load, so it is static HTML
 * (no JS). It must be an island (`navMeta`) on a prerendered page (who is
 * looking is only known in the browser) or when the agent surface is on
 * (its navigation actions run in the browser).
 */
export type NavMetaView =
    | { readonly _tag: 'Static' }
    | { readonly _tag: 'Island' }

export function navMetaView(
    model: RouteModel,
    agents: 'on' | 'off'
): NavMetaView {
    return model.viewer._tag === 'Deferred' || agents === 'on'
        ? { _tag: 'Island' }
        : { _tag: 'Static' }
}

/**
 * Presence for the current page ("N people here", the page's `page:<Route>`
 * room) only where the route table opts in (`presence: true`): a page
 * without it ships no presence JS (and no JS at all without other islands).
 */
export type PagePresenceView =
    | { readonly _tag: 'Room'; readonly room: ReturnType<typeof pageRoom> }
    | { readonly _tag: 'None' }

export function pagePresenceView(model: RouteModel): PagePresenceView {
    const tag = model.route._tag
    return routePresence({ table: model.paths, route: model.route }) &&
        isPageRoomKey(tag)
        ? { _tag: 'Room', room: pageRoom(tag) }
        : { _tag: 'None' }
}

/**
 * The phone-style bottom bar the account page draws (`TabBar`): plain
 * links, the account one active. Icons are kit `IconName`s.
 */
export function phoneTabItems(paths: AppPaths): readonly TabBarItem[] {
    const href = (route: PathRoute) => hrefFor({ table: paths, route })
    return [
        {
            id: 'live',
            href: href(to.liveDemo()),
            label: 'Live demo',
            icon: 'home',
            active: 'Inactive',
        },
        {
            id: 'architecture',
            href: href(to.architecture()),
            label: 'Architecture',
            icon: 'book',
            active: 'Inactive',
        },
        {
            id: 'plan',
            href: href(to.planDetail(DEMO_PLAN_ID, 'gear')),
            label: 'Plan',
            icon: 'calendar',
            active: 'Inactive',
        },
        {
            id: 'account',
            href: href(to.account()),
            label: 'Account',
            icon: 'user',
            active: 'Active',
            testId: 'tab-bar-account',
        },
    ]
}

/** The account page's "more" menu (`LinkList`). */
export function accountLinks(paths: AppPaths): readonly LinkListItem[] {
    const href = (route: PathRoute) => hrefFor({ table: paths, route })
    return [
        {
            id: 'stats',
            href: href(to.planDetail(DEMO_PLAN_ID, 'stats')),
            label: 'Plan stats',
            icon: 'target',
            hint: 'A server-rendered tab',
            testId: 'account-link-stats',
        },
        {
            id: 'architecture',
            href: href(to.architecture()),
            label: 'Architecture & Code',
            icon: 'help',
            hint: 'A prerendered page',
            badge: { label: 'New', tone: 'info' },
        },
    ]
}

/**
 * Links across the demo as tabs (`Tabs`): the account page draws them as
 * an underline row that scrolls sideways, and as count chips.
 */
export function demoSectionTabs(paths: AppPaths): readonly TabItem[] {
    const href = (route: PathRoute) => hrefFor({ table: paths, route })
    return [
        {
            id: 'account',
            href: href(to.account()),
            label: 'Account',
            active: 'Active',
        },
        {
            id: 'gear',
            href: href(to.planDetail(DEMO_PLAN_ID, 'gear')),
            label: 'Gear',
            active: 'Inactive',
            count: 6,
        },
        {
            id: 'stats',
            href: href(to.planDetail(DEMO_PLAN_ID, 'stats')),
            label: 'Stats',
            active: 'Inactive',
            count: 2,
        },
        {
            id: 'architecture',
            href: href(to.architecture()),
            label: 'Architecture',
            active: 'Inactive',
        },
        {
            id: 'live',
            href: href(to.liveDemo()),
            label: 'Live demo',
            active: 'Inactive',
        },
    ]
}

/**
 * The section tabs as count chips, plus an unlinked chip: "Trades" has a
 * count of 0, nothing to filter to, so it has no `href`.
 */
export function demoChipTabs(paths: AppPaths): readonly TabItem[] {
    return [
        ...demoSectionTabs(paths),
        { id: 'trades', label: 'Trades', active: 'Inactive', count: 0 },
    ]
}

/**
 * A character's base stats as stat bars (`BarChart variant="stat"`), each
 * out of the 255 cap; the model formats the value shown.
 */
export function demoStatBars(): readonly BarChartItem[] {
    const stats = [
        ['stamina', 'Stamina', 45],
        ['strength', 'Strength', 49],
        ['agility', 'Agility', 128],
        ['intellect', 'Intellect', 231],
    ] as const
    return stats.map(([id, label, value]) => ({
        id,
        label,
        value,
        valueText: `${value} / 255`,
    }))
}
