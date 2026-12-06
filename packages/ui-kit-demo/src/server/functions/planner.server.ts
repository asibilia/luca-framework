import type { ResultValue } from '@alecsibilia/ui-kit/logic'
import { GET, PRIVATE_READ, sharedRead } from '@alecsibilia/ui-kit/server'

import type {
    CharacterLoadError,
    CharacterOverview,
    GearPlan,
    PlanLoadError,
    SaveDraftError,
    SaveDraftInput,
    SimTelemetryError,
    SimTelemetrySnapshot,
} from '../../schemas/planner.schema.ts'
import { runApp, runRead } from '../layer.ts'
import {
    getCharacterProgram,
    getPlanProgram,
    saveDraftProgram,
} from '../programs/planner.programs.ts'
import { getSimStatsProgram } from '../programs/telemetry.programs.ts'

/*
 * Every function here is a public HTTP endpoint (function-level
 * `"use server"`). Each one hands its raw argument to a `*Program` that
 * decodes it first (`ValidationFailed` on a bad payload) and runs it with
 * the kit's runner. The TypeScript parameter types are for callers only.
 *
 * Reads are `GET(...)`: plain GETs that never write, with a cache policy
 * each (read caching: "cache where it makes sense"):
 *
 * | Read            | Policy  | Edge TTL / stale | Why |
 * |-----------------|---------|------------------|-----|
 * | `loadCharacter` | Shared  | 60 s / 300 s     | Public profile, changes only on a sync. |
 * | `loadPlan`      | Private | none             | User-edited and autosaved: the editor must see its own save. |
 * | `loadSimStats`  | Shared  | 1 s / 5 s        | A new sample every 1.5 s: caching only collapses bursts. |
 *
 * Nothing else lives at module level: after the compiler swaps each body
 * for a client reference, this module is in the client bundle.
 */

const READ_CACHE = {
    loadCharacter: sharedRead<CharacterOverview>({
        maxAgeSec: 60,
        staleWhileRevalidateSec: 300,
        tags: (character) => ['character', `character:${character.id}`],
    }),
    loadPlan: PRIVATE_READ,
    loadSimStats: sharedRead<SimTelemetrySnapshot>({
        maxAgeSec: 1,
        staleWhileRevalidateSec: 5,
        tags: () => ['sim-stats'],
    }),
} as const

export const loadCharacter = GET(
    async (
        id: string
    ): Promise<ResultValue<CharacterOverview, CharacterLoadError>> => {
        'use server'
        return runRead({
            policy: READ_CACHE.loadCharacter,
            program: getCharacterProgram(id),
        })
    }
)

export const loadPlan = GET(
    async (planId: string): Promise<ResultValue<GearPlan, PlanLoadError>> => {
        'use server'
        return runRead({
            policy: READ_CACHE.loadPlan,
            program: getPlanProgram(planId),
        })
    }
)

export const loadSimStats = GET(
    async (options?: {
        readonly simulate_overload?: boolean
    }): Promise<ResultValue<SimTelemetrySnapshot, SimTelemetryError>> => {
        'use server'
        return runRead({
            policy: READ_CACHE.loadSimStats,
            program: getSimStatsProgram(options),
        })
    }
)

/**
 * Saves a gear plan draft. Succeeds only when `input.version` is exactly
 * the server's version; otherwise `SaveConflict` (stale or ahead).
 */
export async function saveDraft(
    input: SaveDraftInput
): Promise<ResultValue<GearPlan, SaveDraftError>> {
    'use server'
    return runApp(saveDraftProgram(input))
}
