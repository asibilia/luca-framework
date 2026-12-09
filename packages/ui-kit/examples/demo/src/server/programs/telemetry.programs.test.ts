import {
    runEffectResult,
    UNEXPECTED_SERVER_ERROR_MESSAGE,
} from '@alecsibilia/ui-kit/server'
import { describe, expect, it } from 'bun:test'
import { Effect, Layer } from 'effect'

import { getSimStatsProgram } from './telemetry.programs.ts'

import { callProgram } from '../../../tests/support/fake-app-env.ts'
import { SimOverloaded } from '../../schemas/planner.schema.ts'
import { SimTelemetry } from '../services/telemetry.services.ts'

/** A SimTelemetry Layer whose `sample` runs `sample`. */
const telemetryLayer = (
    sample: (options?: {
        readonly simulate_overload?: boolean
    }) => ReturnType<SimTelemetry['Service']['sample']>
) => Layer.succeed(SimTelemetry, SimTelemetry.of({ sample }))

describe('telemetry programs', () => {
    it('returns a typed SimOverloaded error when SimTelemetry is overloaded', async () => {
        const fake = telemetryLayer((options) =>
            options?.simulate_overload
                ? Effect.fail(
                      new SimOverloaded({
                          queue_depth: 2048,
                          retry_after_sec: 5,
                          message: 'Cluster saturated',
                      })
                  )
                : Effect.succeed({
                      run_number: 1,
                      iterations_per_sec: 50000,
                      queue_depth: 2,
                      p95_latency_ms: 32,
                      active_workers: 16,
                      sampled_at: Date.UTC(2026, 11, 4, 10, 0, 1),
                      latency_ms: 0,
                  })
        )
        const okRes = await runEffectResult({
            effect: getSimStatsProgram({ simulate_overload: false }),
            layer: fake,
        })
        expect(okRes._tag).toBe('Ok')
        expect(
            await runEffectResult({
                effect: getSimStatsProgram({ simulate_overload: true }),
                layer: fake,
            })
        ).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'SimOverloaded',
                queue_depth: 2048,
                retry_after_sec: 5,
                message: 'Cluster saturated',
            },
        })
    })

    it('decodes its input: a non-boolean flag is ValidationFailed; the real sample never writes', async () => {
        const bad = await callProgram(
            getSimStatsProgram({ simulate_overload: 'yes' })
        )
        expect(bad.result).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'ValidationFailed' },
        })
        const real = await callProgram(getSimStatsProgram(undefined))
        expect(real.result).toMatchObject({ _tag: 'Ok' })
        if (real.result._tag === 'Ok') {
            expect(real.result.value.run_number).toBeGreaterThan(0)
        }
    })

    it('a failure crosses the wire as _tag, message and schema fields only', async () => {
        const res = await runEffectResult({
            effect: getSimStatsProgram(undefined),
            layer: telemetryLayer(() =>
                Effect.fail({
                    _tag: 'SimOverloaded',
                    queue_depth: 1,
                    retry_after_sec: 2,
                    message: 'Busy',
                    stack: 'Error: Busy\n    at secret.ts:1:1',
                    cause: new Error('db password=hunter2'),
                    name: 'SimOverloaded',
                    toJSON: () => ({}),
                } as unknown as SimOverloaded)
            ),
        })
        expect(res).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'SimOverloaded',
                queue_depth: 1,
                retry_after_sec: 2,
                message: 'Busy',
            },
        })
        if (res._tag !== 'Err') return
        expect(Object.getPrototypeOf(res.error)).toBe(Object.prototype)
    })

    it('a defect is rethrown as a bare generic error (no message, stack or cause)', async () => {
        const dying = telemetryLayer(() =>
            Effect.die(new Error('db password=hunter2'))
        )
        const originalConsoleError = console.error
        console.error = () => {}
        let thrown: unknown
        try {
            await runEffectResult({
                effect: getSimStatsProgram(undefined),
                layer: dying,
            })
        } catch (error) {
            thrown = error
        } finally {
            console.error = originalConsoleError
        }
        expect(thrown).toBeInstanceOf(Error)
        const error = thrown as Error
        expect(error.message).toBe(UNEXPECTED_SERVER_ERROR_MESSAGE)
        expect(error.cause).toBeUndefined()
        expect(String(error.stack)).not.toContain('hunter2')
    })
})
