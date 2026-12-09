import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import {
    initialTelemetryRequestModel,
    TelemetryMode,
    updateTelemetryRequest,
} from './telemetry.model.ts'

describe('telemetry.model', () => {
    it('switches mode through the query input and re-asks with a kit Refetch (no counter)', () => {
        story(updateTelemetryRequest, initialTelemetryRequestModel)
            .send({ _tag: 'ErrorSimulated' })
            .expectModel((m) =>
                expect(m.mode).toBe(TelemetryMode.SimulatedError)
            )
            .expectCommands([])
            .send({ _tag: 'ErrorSimulated' })
            .expectCommands([
                {
                    _tag: 'Refetch',
                    queryId: 'planner/simStats',
                    inputKey: '{"simulate_overload":true}',
                },
            ])
            .send({ _tag: 'RetryRequested' })
            .expectModel((m) => expect(m.mode).toBe(TelemetryMode.Normal))
            .expectCommands([])
            .send({ _tag: 'RefreshRequested' })
            .expectCommands([
                {
                    _tag: 'Refetch',
                    queryId: 'planner/simStats',
                    inputKey: '{"simulate_overload":false}',
                },
            ])
    })
})
