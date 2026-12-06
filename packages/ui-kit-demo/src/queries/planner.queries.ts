import { createQueryRegistry } from '@alecsibilia/ui-kit/logic'

import { loadLiveFeed } from '../server/functions/live-feed.server.ts'
import {
    loadCharacter,
    loadPlan,
    loadSimStats,
} from '../server/functions/planner.server.ts'

/**
 * Per-feature query registry for the Planner route.
 * Registries are scoped per feature (rather than one giant app-wide registry)
 * so unused route queries stay tree-shakeable across client bundles. The id
 * (`"planner"`) makes each query's id `"planner/<name>"`, which `listen`,
 * `refetch` and mutation `invalidates` refer to.
 */
export const plannerQueries = createQueryRegistry({
    id: 'planner',
    queries: {
        character: loadCharacter,
        liveFeed: loadLiveFeed,
        plan: loadPlan,
        simStats: loadSimStats,
    },
})
