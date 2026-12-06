import { decodeInput } from '@alecsibilia/ui-kit/server'
import { Effect } from 'effect'

import { LoadSimStatsInput } from '../../schemas/planner.schema.ts'
import { SimTelemetry } from '../services/telemetry.services.ts'

/** One sim telemetry sample (the telemetry panel's poll). */
export const getSimStatsProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const options = yield* decodeInput({
            schema: LoadSimStatsInput,
            what: 'sim options',
        })(raw)
        const telemetry = yield* SimTelemetry
        return yield* telemetry.sample(options)
    })
