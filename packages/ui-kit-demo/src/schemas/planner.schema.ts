import type {
    PlainTaggedError,
    ValidationFailed,
} from '@alecsibilia/ui-kit/server'
import { Schema } from 'effect'

/*
 * Wire shapes of the planner's server functions. Every time crossing the
 * wire is epoch milliseconds (UTC, `Schema.Number`); views format it with
 * the selectors in `format.model.ts` (`en-US`, UTC), so SSR and the browser
 * print the same text and the page uses one format.
 */

export const GearSlotSchema = Schema.Literals([
    'head',
    'chest',
    'weapon',
    'trinket',
])

export const SlotLoadoutSchema = Schema.Struct({
    head: Schema.NullOr(Schema.String),
    chest: Schema.NullOr(Schema.String),
    weapon: Schema.NullOr(Schema.String),
    trinket: Schema.NullOr(Schema.String),
})

export const GearPlanSchema = Schema.Struct({
    plan_id: Schema.String,
    character_name: Schema.String,
    version: Schema.Int,
    slots: SlotLoadoutSchema,
    dps: Schema.Number,
    /** Epoch ms. */
    saved_at: Schema.Number,
    latency_ms: Schema.Int,
})

export const SaveDraftInputSchema = Schema.Struct({
    plan_id: Schema.String,
    version: Schema.Int,
    slots: SlotLoadoutSchema,
})

export const CharacterOverviewSchema = Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    spec: Schema.String,
    realm: Schema.String,
    guild: Schema.String,
    ilvl: Schema.Number,
    /** Epoch ms. */
    loaded_at: Schema.Number,
    latency_ms: Schema.Int,
})

export const SimTelemetrySchema = Schema.Struct({
    run_number: Schema.Int,
    iterations_per_sec: Schema.Int,
    queue_depth: Schema.Int,
    p95_latency_ms: Schema.Int,
    active_workers: Schema.Int,
    /** Epoch ms. */
    sampled_at: Schema.Number,
    latency_ms: Schema.Int,
})

// Effect 4.2 Schema.TaggedError domain errors
export class PlanNotFound extends Schema.TaggedError<PlanNotFound>()(
    'PlanNotFound',
    {
        plan_id: Schema.String,
        message: Schema.String,
    }
) {}

export class CharacterNotFound extends Schema.TaggedError<CharacterNotFound>()(
    'CharacterNotFound',
    {
        character_id: Schema.String,
        message: Schema.String,
    }
) {}

export class SaveConflict extends Schema.TaggedError<SaveConflict>()(
    'SaveConflict',
    {
        plan_id: Schema.String,
        expected_version: Schema.Int,
        actual_version: Schema.Int,
        message: Schema.String,
    }
) {}

export class SimOverloaded extends Schema.TaggedError<SimOverloaded>()(
    'SimOverloaded',
    {
        queue_depth: Schema.Int,
        retry_after_sec: Schema.Int,
        message: Schema.String,
    }
) {}

// Plain serializable TS types derived from Schemas (imported type-only in client!)
export type GearPlan = typeof GearPlanSchema.Type
export type SaveDraftInput = typeof SaveDraftInputSchema.Type
export type CharacterOverview = typeof CharacterOverviewSchema.Type
export type SimTelemetrySnapshot = typeof SimTelemetrySchema.Type

export type CharacterLoadError = PlainTaggedError<
    CharacterNotFound | ValidationFailed
>
export type PlanLoadError = PlainTaggedError<PlanNotFound | ValidationFailed>
export type SaveDraftError = PlainTaggedError<
    PlanNotFound | SaveConflict | ValidationFailed
>
export type SimTelemetryError = PlainTaggedError<
    SimOverloaded | ValidationFailed
>

/** `loadSimStats` input: nothing, or the demo's overload switch. */
export const LoadSimStatsInput = Schema.UndefinedOr(
    Schema.Struct({ simulate_overload: Schema.optional(Schema.Boolean) })
)
