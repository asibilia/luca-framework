import { createMutationRegistry } from '@alecsibilia/ui-kit/logic'

import { plannerQueries } from '../queries/planner.queries.ts'
import { saveDraft } from '../server/functions/planner.server.ts'

/**
 * The planner's writes, declared next to its reads: each entry is a
 * `"use server"` function plus the queries it makes stale. Command
 * handlers run them with `ctx.mutate(...)`; after `Ok` the kit refetches
 * `planner/plan` everywhere on the page, and the planner model reconciles
 * from it (`PlanRefetched`).
 */
export const plannerMutations = createMutationRegistry({
    id: 'planner',
    mutations: {
        saveDraft: { run: saveDraft, invalidates: [plannerQueries.plan] },
    },
})
