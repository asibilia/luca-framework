import type { SiteHead } from '@alecsibilia/ui-kit/logic'
import type { AgentSurfaceFlag, SiteSettings } from '@alecsibilia/ui-kit/logic'

/**
 * Site-wide head defaults: every route's head (`routes.ts`) is shown
 * through these (title template, absolute canonical / Open Graph URLs,
 * share image). Read by `App.tsx` (`<AppScope site>`), the sitemap /
 * robots build step (`scripts/seo-files.ts`) and the dev server.
 *
 * `origin` is the production origin, used for every absolute URL
 * (canonical, `og:url`, sitemap). Placeholder until prod gets its custom
 * domain under `foreverturbo.com` (`alchemy.run.ts`): previews then
 * point their canonicals at prod, which is what we want.
 */
export const siteHead: SiteHead = {
    name: 'Forever Turbo Spike',
    origin: 'https://spike.foreverturbo.com',
    lang: 'en',
    locale: 'en_US',
    titleTemplate: '%s · Forever Turbo Spike',
    description:
        'A Solid 2 + Effect 4 spike: whole-page SSR on Cloudflare Workers, Foldkit-style models, typed server reads and writes, and lazy islands.',
    image: '/og-card.png',
}

/**
 * The agent action surface (`<AgentActions>`: a manifest in the head and
 * WebMCP tools in the browser). Draft, behind a flag: on in `vite dev`,
 * off in builds unless built with `VITE_AGENT_SURFACE=on`
 * (`VITE_AGENT_SURFACE=off` turns it off in dev). Vite inlines the value
 * into both the server and the client build, so SSR and hydration agree.
 */
export const agentSurface: AgentSurfaceFlag =
    import.meta.env.VITE_AGENT_SURFACE === 'on' ||
    (import.meta.env.DEV === true &&
        import.meta.env.VITE_AGENT_SURFACE !== 'off')
        ? 'on'
        : 'off'

/** What `<AppScope site>` gets. */
export const siteSettings: SiteSettings = {
    head: siteHead,
    agents: agentSurface,
}
