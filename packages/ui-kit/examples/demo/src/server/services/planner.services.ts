import type { Bindings } from '@alecsibilia/ui-kit/server'
import { Clock, Context, Effect, Layer } from 'effect'

import {
    calculateLoadoutDps,
    type SlotLoadout,
} from '../../lib/gear-catalog.ts'
import {
    CharacterNotFound,
    PlanNotFound,
    SaveConflict,
    type CharacterOverview,
    type GearPlan,
    type SaveDraftInput,
} from '../../schemas/planner.schema.ts'
import { appEnv } from '../bindings.ts'

/*
 * The server's services. Each Layer is built once, at module level, and
 * holds no binding: a method that needs D1 or R2 reads the `Bindings`
 * service when it runs, so one call provides only `Bindings.layer(env)`
 * (see `run.ts`). Round 2 measured rebuilding every `Effect.fn` service per
 * call at ~1.2 ms of a ~7 ms request on workerd.
 *
 * Reads never write: page renders, queries and polls only read D1. The
 * feed and telemetry are derived from the clock; only `saveDraft` (D1) and
 * `FeedbackStore.save` (R2) write. Times leave as epoch ms.
 */

/**
 * Runs a D1 call. A rejected promise is a defect (the database is down or
 * the SQL is wrong), which `runEffectResult` logs and sends as `Unexpected`.
 */
const d1 = <A>(run: () => Promise<A>): Effect.Effect<A> => Effect.promise(run)

// ---------------------------------------------------------------------------
// CharacterRepo: static demo data, no binding.
// ---------------------------------------------------------------------------

interface CharacterRepoShape {
    readonly getById: (
        id: string
    ) => Effect.Effect<CharacterOverview, CharacterNotFound>
}

/**
 * Simulated read latencies (`Effect.sleep`) standing in for real backends.
 * `/` is sent whole (every read awaited before the first byte), so the
 * slowest of these is the page's server wait: they are set to plausible
 * edge-backend times, not the 150-1500 ms used to show off streaming.
 */
export const DEMO_LATENCY_MS = {
    character: 40,
    plan: 80,
    telemetry: 120,
    /** The "Simulate Typed Error" path (a browser click; never during SSR). */
    telemetryOverload: 450,
    feed: 60,
    save: 220,
} as const

const CHARACTER_DELAY_MS = DEMO_LATENCY_MS.character

const getCharacterById = Effect.fn('CharacterRepo.getById')(function* (
    id: string
) {
    yield* Effect.sleep(CHARACTER_DELAY_MS)
    if (id !== 'voltar-main') {
        return yield* new CharacterNotFound({
            character_id: id,
            message: `Character profile "${id}" was not found.`,
        })
    }
    return {
        id,
        name: 'Voltar',
        spec: 'Elemental Shaman',
        realm: 'Forever · Camelot',
        guild: '<Turbo>',
        ilvl: 85.4,
        loaded_at: yield* Clock.currentTimeMillis,
        latency_ms: CHARACTER_DELAY_MS,
    }
})

export class CharacterRepo extends Context.Service<
    CharacterRepo,
    CharacterRepoShape
>()('@luca/ui-kit-demo/server/CharacterRepo') {
    static readonly layer = Layer.succeed(CharacterRepo, {
        getById: getCharacterById,
    })
}

// ---------------------------------------------------------------------------
// PlanRepo: plans in D1 (`plans`, see `migrations/0001-spike.sql`).
// ---------------------------------------------------------------------------

interface PlanRow {
    readonly plan_id: string
    readonly character_name: string
    readonly version: number
    readonly slots: string
    /** ISO-8601 UTC. */
    readonly saved_at: string
}

function planFromRow(row: PlanRow, latencyMs: number): GearPlan {
    // `slots` is written only by `saveDraft` from a decoded SlotLoadout.
    const slots = JSON.parse(row.slots) as SlotLoadout
    return {
        plan_id: row.plan_id,
        character_name: row.character_name,
        version: row.version,
        slots,
        dps: calculateLoadoutDps(slots),
        saved_at: Date.parse(row.saved_at),
        latency_ms: latencyMs,
    }
}

const selectPlan = (planId: string) =>
    Effect.gen(function* () {
        const { DB } = yield* appEnv
        return yield* d1(() =>
            DB.prepare(
                'SELECT plan_id, character_name, version, slots, saved_at FROM plans WHERE plan_id = ?1'
            )
                .bind(planId)
                .first<PlanRow>()
        )
    })

interface PlanRepoShape {
    readonly getPlan: (
        planId: string
    ) => Effect.Effect<GearPlan, PlanNotFound, Bindings>
    /** Saves with optimistic concurrency (`loadPlan` is never edge-cached, so there is nothing to purge). */
    readonly saveDraft: (
        input: SaveDraftInput
    ) => Effect.Effect<GearPlan, PlanNotFound | SaveConflict, Bindings>
    /** Whether the plan exists (one indexed read, no demo delay): the page status probe. */
    readonly exists: (planId: string) => Effect.Effect<boolean, never, Bindings>
}

const PLAN_DELAY_MS = DEMO_LATENCY_MS.plan
const SAVE_DELAY_MS = DEMO_LATENCY_MS.save

const getPlan = Effect.fn('PlanRepo.getPlan')(function* (planId: string) {
    yield* Effect.sleep(PLAN_DELAY_MS)
    const row = yield* selectPlan(planId)
    if (!row) {
        return yield* new PlanNotFound({
            plan_id: planId,
            message: `Loadout plan "${planId}" does not exist.`,
        })
    }
    return planFromRow(row, PLAN_DELAY_MS)
})

/**
 * Saves a draft with optimistic concurrency: the draft names the version
 * it was edited from, and the save lands only if the server is still at
 * exactly that version (a client claiming a newer version than the server
 * has is as stale as an older one). One statement: compare and bump.
 */
const saveDraft = Effect.fn('PlanRepo.saveDraft')(function* (
    input: SaveDraftInput
) {
    yield* Effect.sleep(SAVE_DELAY_MS)
    const { DB } = yield* appEnv
    const now = yield* Clock.currentTimeMillis
    const updated = yield* d1(() =>
        DB.prepare(
            'UPDATE plans SET version = version + 1, slots = ?1, saved_at = ?2 ' +
                'WHERE plan_id = ?3 AND version = ?4 ' +
                'RETURNING plan_id, character_name, version, slots, saved_at'
        )
            .bind(
                JSON.stringify(input.slots),
                new Date(now).toISOString(),
                input.plan_id,
                input.version
            )
            .first<PlanRow>()
    )
    if (updated) return planFromRow(updated, SAVE_DELAY_MS)

    const existing = yield* selectPlan(input.plan_id)
    if (!existing) {
        return yield* new PlanNotFound({
            plan_id: input.plan_id,
            message: `Cannot save: plan "${input.plan_id}" does not exist.`,
        })
    }
    return yield* new SaveConflict({
        plan_id: input.plan_id,
        expected_version: existing.version,
        actual_version: input.version,
        message: `Plan version v${input.version} does not match the server's v${existing.version}.`,
    })
})

const planExists = Effect.fn('PlanRepo.exists')(function* (planId: string) {
    const { DB } = yield* appEnv
    const row = yield* d1(() =>
        DB.prepare('SELECT 1 AS found FROM plans WHERE plan_id = ?1')
            .bind(planId)
            .first()
    )
    return row !== null
})

export class PlanRepo extends Context.Service<PlanRepo, PlanRepoShape>()(
    '@luca/ui-kit-demo/server/PlanRepo'
) {
    static readonly layer = Layer.succeed(PlanRepo, {
        getPlan,
        saveDraft,
        exists: planExists,
    })
}
