import { Clock, Context, Effect, Layer } from 'effect'

// ---------------------------------------------------------------------------
// SimTelemetry: a read, derived from the clock (no counter write).
// ---------------------------------------------------------------------------
import { DEMO_LATENCY_MS } from './planner.services.ts'

import {
    SimOverloaded,
    type SimTelemetrySnapshot,
} from '../../schemas/planner.schema.ts'

/** One telemetry "run" per this many ms since `TELEMETRY_EPOCH_MS`. */
export const TELEMETRY_RUN_MS = 1500
/** Where run numbers count from (2026-01-01 UTC). */
export const TELEMETRY_EPOCH_MS = Date.UTC(2026, 0, 1)

interface SimTelemetryShape {
    readonly sample: (options?: {
        readonly simulate_overload?: boolean
    }) => Effect.Effect<SimTelemetrySnapshot, SimOverloaded>
}

/** The telemetry sample at `nowMs`: a pure function of the instant. */
export function telemetryAt(
    nowMs: number,
    latencyMs: number
): SimTelemetrySnapshot {
    const run = Math.max(
        1,
        Math.floor((nowMs - TELEMETRY_EPOCH_MS) / TELEMETRY_RUN_MS)
    )
    const jitter = (run * 137) % 420
    return {
        run_number: run,
        iterations_per_sec: 48_200 + jitter * 12,
        queue_depth: 6 + (run % 9),
        p95_latency_ms: 38 + (run % 15),
        active_workers: 16,
        sampled_at: nowMs,
        latency_ms: latencyMs,
    }
}

const sampleTelemetry = Effect.fn('SimTelemetry.sample')(function* (options?: {
    readonly simulate_overload?: boolean
}) {
    const delayMs = options?.simulate_overload
        ? DEMO_LATENCY_MS.telemetryOverload
        : DEMO_LATENCY_MS.telemetry
    yield* Effect.sleep(delayMs)
    if (options?.simulate_overload) {
        return yield* new SimOverloaded({
            queue_depth: 1482,
            retry_after_sec: 4,
            message:
                'Sim cluster queue saturated (1,482 pending jobs). Retry shortly.',
        })
    }
    return telemetryAt(yield* Clock.currentTimeMillis, delayMs)
})

export class SimTelemetry extends Context.Service<
    SimTelemetry,
    SimTelemetryShape
>()('@luca/ui-kit-demo/server/SimTelemetry') {
    static readonly layer = Layer.succeed(SimTelemetry, {
        sample: sampleTelemetry,
    })
}
