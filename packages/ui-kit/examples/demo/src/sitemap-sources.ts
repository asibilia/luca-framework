import type { SitemapProviders } from '@alecsibilia/ui-kit/logic'

import { DEMO_PLAN_ID } from './lib/demo-plan.ts'
import type { AppRoutes } from './routes.ts'

/**
 * Params lists for the sitemap's param routes, read at build time by
 * `scripts/seo-files.ts` (and by the dev server). A public param route
 * with no provider is left out of the sitemap (the build prints it).
 *
 * The build has no bindings, so a provider can't read D1 directly. Here
 * the list is the seeded demo plan; a real app would read a build-time
 * export (an R2 object, `wrangler d1 export`, or a public listing read
 * from the deployed site) and keep it under the 50,000-URL file limit.
 */
export const sitemapSources: SitemapProviders<AppRoutes> = {
    PlanDetail: async () => [{ planId: DEMO_PLAN_ID }],
}
