import { createRunner } from '@alecsibilia/ui-kit/server'
import { Layer } from 'effect'

import { AccountRepo } from './services/account.services.ts'
import { FeedbackStore } from './services/architecture.services.ts'
import { MarketFeed } from './services/live-feed.services.ts'
import { PlanMembersRepo } from './services/plan-collab.services.ts'
import { CharacterRepo, PlanRepo } from './services/planner.services.ts'
import { SimTelemetry } from './services/telemetry.services.ts'

import { resources } from '../resources.ts'

/**
 * Every service, built once at module level. Holds no binding: a method
 * that needs D1 or R2 reads the kit's `Bindings` when it runs, and each
 * call adds only its per-request services (the kit's runner).
 */
export const AppLayer = Layer.mergeAll(
    AccountRepo.layer,
    CharacterRepo.layer,
    PlanRepo.layer,
    SimTelemetry.layer,
    MarketFeed.layer,
    FeedbackStore.layer,
    PlanMembersRepo.layer
)

/**
 * Runs programs for server functions (`runApp` writes, `runRead` GET reads
 * with their cache policy) and outside a call (`runWithEnv`).
 */
export const { runApp, runRead, runWithEnv, callServicesLayer } = createRunner({
    resources,
    layer: AppLayer,
})
