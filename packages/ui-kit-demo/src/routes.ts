import {
    lazyPage,
    searchParam,
    type RouterAuth,
    type RouteTable,
} from '@alecsibilia/ui-kit/logic'

/**
 * The app's one route table: every route's path (with `:params`), search
 * params, render mode (`ssr` defaults to `"whole"`; `"stream"` is opt-in),
 * navigation (default a full load; `{ client: "<section>" }` opts a route
 * into client navigation within that named section, see
 * `packages/ui-kit/docs/ui-kit-page-transitions.md`), speculation
 * (`prefetch` on hover by default, `prerender` opt-in), live page
 * presence (`presence: true` opt-in), auth, head (title, description, canonical, Open Graph, robots, JSON-LD;
 * required on public routes, lint `ui-kit/route-head-required`) and lazy page
 * import (one client chunk per page).
 *
 * Read by:
 * - the Worker (`worker/`): `routeEntryFor({ table: routes, url })` gives the entry,
 *   tag and decoded params; `auth: "required"` routes redirect to `SignIn`
 *   when there is no session, before any render; prerendered paths are
 *   static assets; anything else is the NotFound page with status 404;
 * - `ui-kit prerender`: writes every `render: "prerender"` path at build time;
 * - `scripts/seo-files.ts`: `sitemap.xml` and `robots.txt` (public,
 *   indexable routes; param routes through `src/sitemap-sources.ts`);
 * - the route model (`routePathsOf(routes)` and `routeAuth` as `init`
 *   flags: paths, search specs, auth, render) and `App.tsx`
 *   (`createRoutePages(routes)`). The kit's route model guards
 *   `auth: "required"` routes in the browser the same way the Worker does.
 *
 * Server-safe: nothing here runs at import time (page imports are thunks,
 * `searchParam` builds plain data), so Bun scripts and the Worker can import
 * it without loading Solid or any page.
 */
export const routes = {
    LiveDemo: {
        path: '/',
        render: 'ssr',
        // Section "app", with the plan page (packages/ui-kit/docs/ui-kit-page-transitions.md): the
        // plan's presence badge and the planner's drafts survive the swap.
        // A link to another section (`/account`) is a full load.
        navigation: { client: 'app' },
        presence: true,
        // `ssr` defaults to "whole": every panel's data is in the HTML (JS off,
        // crawlers, agents). Nothing on this page is slow enough, or
        // unimportant enough, to stream (packages/ui-kit/docs/ui-kit-architecture.md, Rendering).
        head: {
            title: 'Live demo: whole-page SSR, Foldkit models and islands',
            description:
                'A Solid 2 + Effect 4 gear planner on Cloudflare Workers: server-rendered panels, a Foldkit-style planner that autosaves to D1, a Durable Object live feed, and lazy islands.',
            jsonLd: [
                {
                    '@type': 'WebSite',
                    name: 'Forever Turbo Spike',
                    url: 'https://spike.foreverturbo.com/',
                },
                {
                    '@type': 'WebApplication',
                    name: 'Gear Loadout Planner',
                    applicationCategory: 'GameApplication',
                    operatingSystem: 'Any (web browser)',
                    offers: {
                        '@type': 'Offer',
                        price: '0',
                        priceCurrency: 'USD',
                    },
                },
            ],
        },
        page: lazyPage(() => import('./pages/live-demo-page.tsx')),
    },
    Architecture: {
        path: '/architecture',
        render: 'prerender',
        // Static from the CDN: prerendered on hover (its islands wait until
        // the page is shown). Links into it are full loads (hash CSP).
        speculate: 'prerender',
        head: {
            title: 'Architecture',
            description:
                'How the kit is put together: route table, queries and mutations, Foldkit models, whole-page SSR and prerender, head and meta, and the agent action surface, with the real source of each part.',
            ogType: 'article',
            jsonLd: [
                {
                    '@type': 'TechArticle',
                    headline: 'Solid 2 + Effect 4 kit architecture',
                    about: [
                        'Solid 2',
                        'Effect 4',
                        'Cloudflare Workers',
                        'Elm architecture',
                    ],
                },
            ],
        },
        page: lazyPage(() => import('./pages/architecture-page.tsx')),
    },
    PlanDetail: {
        path: '/plans/:planId',
        search: {
            tab: searchParam.oneOf({
                values: ['gear', 'stats'],
                fallback: 'gear',
            }),
        },
        render: 'ssr',
        navigation: { client: 'app' },
        presence: true,
        // From the URL alone; the page refines it once the plan is in (`<Head>`).
        // Canonical: the path without `?tab=` (a tab is the same page).
        head: (route) => ({
            title: `Gear plan ${route.params.planId ?? ''}`,
            description: `Saved gear loadout ${route.params.planId ?? ''}: equipped items per slot, projected DPS and revision.`,
        }),
        page: lazyPage(() => import('./pages/plan-detail-page.tsx')),
    },
    Account: {
        path: '/account',
        render: 'ssr',
        // Forms that work with JS off: send the page whole, data included.
        ssr: 'whole',
        auth: 'required',
        // Section "account", with sign-in: signing in swaps to the account page
        // without a new document; links to the rest of the app are full loads.
        navigation: { client: 'account' },
        head: {
            title: 'Your account',
            description: 'Your display name and session.',
            robots: 'noindex, nofollow',
        },
        page: lazyPage(() => import('./pages/account-page.tsx')),
    },
    SignIn: {
        path: '/sign-in',
        /** Where to go after signing in (a path in this table; anything else goes to `/account`). */
        search: { next: searchParam.text({ fallback: '', maxLength: 200 }) },
        render: 'ssr',
        ssr: 'whole',
        navigation: { client: 'account' },
        head: {
            title: 'Sign in',
            description:
                'Sign in to save gear plans and set your display name.',
            robots: 'noindex',
        },
        page: lazyPage(() => import('./pages/account-sign-in-page.tsx')),
    },
    NotFound: {
        path: null,
        render: 'ssr',
        head: {
            title: 'Page not found',
            description: 'Nothing lives at this address.',
            robots: 'noindex',
        },
        page: lazyPage(() => import('./pages/not-found-page.tsx')),
    },
} as const satisfies RouteTable<AppSection>

/**
 * The app's client-navigation sections, a closed set: a route names one
 * in `navigation: { client: ... }` (a typo is a type error; lint
 * `ui-kit/route-navigation` checks the literal). Pages swap in place only
 * within a section; crossing sections is a full load.
 */
export type AppSection = 'app' | 'account'

export type AppRoutes = typeof routes

/**
 * The sign-in route, named once for the kit's route model (`initRouter`):
 * where `auth: "required"` routes send an anonymous visitor (with
 * `?next=` the page, like the Worker's redirect), and where to go after
 * sign-in when `next` is not a page of this table.
 */
export const routeAuth = {
    signIn: 'SignIn',
    nextParam: 'next',
    home: 'Account',
} as const satisfies RouterAuth<AppRoutes>
