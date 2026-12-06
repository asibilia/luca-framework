import { runEffectResult } from '@alecsibilia/ui-kit/server'
import { describe, expect, it } from 'bun:test'
import { Effect, Layer } from 'effect'

import {
    getCharacterProgram,
    getPlanProgram,
    planExistsProgram,
    saveDraftProgram,
} from './planner.programs.ts'

import {
    callProgram,
    fakeAppEnv,
    fakeDemoD1,
} from '../../../tests/support/fake-app-env.ts'
import {
    CharacterNotFound,
    PlanNotFound,
    SaveConflict,
} from '../../schemas/planner.schema.ts'
import { CharacterRepo, PlanRepo } from '../services/planner.services.ts'

const EMPTY_SLOTS = { head: null, chest: null, weapon: null, trinket: null }

describe('planner programs with swappable test Layers', () => {
    it('returns Ok<GearPlan> from a fake PlanRepo, and a plain SaveConflict', async () => {
        const fakePlanLayer = Layer.succeed(
            PlanRepo,
            PlanRepo.of({
                exists: () => Effect.succeed(true),
                getPlan: (plan_id) =>
                    Effect.succeed({
                        plan_id,
                        character_name: 'FakeVoltar',
                        version: 7,
                        slots: {
                            head: 'helm-earthshatter',
                            chest: null,
                            weapon: 'wep-wraith-blade',
                            trinket: null,
                        },
                        dps: 1084,
                        saved_at: Date.UTC(2026, 11, 4, 10, 0, 0),
                        latency_ms: 0,
                    }),
                saveDraft: () =>
                    Effect.fail(
                        new SaveConflict({
                            plan_id: 'voltar-main',
                            expected_version: 8,
                            actual_version: 7,
                            message: 'Conflict in fake repo',
                        })
                    ),
            })
        )

        const loaded = await runEffectResult({
            effect: getPlanProgram('voltar-main'),
            layer: fakePlanLayer,
        })
        expect(loaded._tag).toBe('Ok')
        if (loaded._tag === 'Ok') {
            expect(loaded.value.character_name).toBe('FakeVoltar')
            expect(loaded.value.version).toBe(7)
        }

        const conflicted = await runEffectResult({
            effect: saveDraftProgram({
                plan_id: 'voltar-main',
                version: 7,
                slots: EMPTY_SLOTS,
            }),
            layer: fakePlanLayer,
        })
        expect(conflicted._tag).toBe('Err')
        if (conflicted._tag === 'Err') {
            expect(conflicted.error._tag).toBe('SaveConflict')
            // A plain JSON-serializable object, not an Error instance.
            expect(conflicted.error instanceof Error).toBe(false)
            expect(Object.getPrototypeOf(conflicted.error)).toBe(
                Object.prototype
            )
        }
    })

    it('returns typed PlanNotFound, and ValidationFailed before the repo runs', async () => {
        const fakeNotFoundLayer = Layer.succeed(
            PlanRepo,
            PlanRepo.of({
                exists: () => Effect.succeed(true),
                getPlan: (plan_id) =>
                    Effect.fail(
                        new PlanNotFound({
                            plan_id,
                            message: `Missing ${plan_id}`,
                        })
                    ),
                saveDraft: (input) =>
                    Effect.fail(
                        new PlanNotFound({
                            plan_id: input.plan_id,
                            message: `Missing ${input.plan_id}`,
                        })
                    ),
            })
        )

        const missing = await runEffectResult({
            effect: getPlanProgram('unknown'),
            layer: fakeNotFoundLayer,
        })
        expect(missing).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'PlanNotFound',
                plan_id: 'unknown',
                message: 'Missing unknown',
            },
        })

        for (const raw of [{ invalid: true }, { plan_id: 'x', version: 1 }]) {
            const invalid = await runEffectResult({
                effect: saveDraftProgram(raw),
                layer: fakeNotFoundLayer,
            })
            expect(invalid._tag).toBe('Err')
            if (invalid._tag === 'Err') {
                expect(invalid.error._tag).toBe('ValidationFailed')
                expect(invalid.error.message).toStartWith(
                    'Invalid draft payload:'
                )
            }
        }
        const empty = await runEffectResult({
            effect: getPlanProgram(''),
            layer: fakeNotFoundLayer,
        })
        expect(empty).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'ValidationFailed' },
        })
    })

    it('returns CharacterNotFound (not PlanNotFound) for an unknown character, fake or real', async () => {
        const fakeCharacterLayer = Layer.succeed(
            CharacterRepo,
            CharacterRepo.of({
                getById: (id) =>
                    Effect.fail(
                        new CharacterNotFound({
                            character_id: id,
                            message: `Character profile "${id}" was not found.`,
                        })
                    ),
            })
        )
        expect(
            await runEffectResult({
                effect: getCharacterProgram('nobody'),
                layer: fakeCharacterLayer,
            })
        ).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'CharacterNotFound',
                character_id: 'nobody',
                message: 'Character profile "nobody" was not found.',
            },
        })

        const fromLive = await runEffectResult({
            effect: getCharacterProgram('nobody'),
            layer: CharacterRepo.layer,
        })
        expect(fromLive).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'CharacterNotFound', character_id: 'nobody' },
        })
    })
})

describe('PlanRepo over D1 (module-level Layer, Bindings per call)', () => {
    const draft = {
        plan_id: 'voltar-main',
        version: 1,
        slots: { ...EMPTY_SLOTS, head: 'helm-earthshatter' },
    }

    it('saves a plan: the next read sees it with epoch-ms times; reads never write; an unknown plan is PlanNotFound', async () => {
        const db = fakeDemoD1()
        const env = fakeAppEnv({ DB: db })
        const before = await callProgram(getPlanProgram('voltar-main'), {
            env,
        })
        expect(before.result._tag).toBe('Ok')
        expect(db.writes()).toBe(0)

        const saved = await callProgram(saveDraftProgram(draft), { env })
        expect(saved.result).toMatchObject({
            _tag: 'Ok',
            value: { version: 2 },
        })

        const loaded = await callProgram(getPlanProgram('voltar-main'), {
            env,
        })
        if (loaded.result._tag !== 'Ok') throw new Error('expected the plan')
        expect(loaded.result.value.slots.head).toBe('helm-earthshatter')
        expect(Number.isInteger(loaded.result.value.saved_at)).toBe(true)

        const unknown = await callProgram(
            saveDraftProgram({ ...draft, plan_id: 'nobody' }),
            { env }
        )
        expect(unknown.result).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'PlanNotFound' },
        })
    })

    it('a stale or a newer-than-stored version conflicts', async () => {
        const env = fakeAppEnv()
        const run = (input: typeof draft) =>
            callProgram(saveDraftProgram(input), { env }).then((c) => c.result)
        expect((await run(draft))._tag).toBe('Ok')
        expect(await run(draft)).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'SaveConflict' },
        })
        // A client claiming a newer version than the server has conflicts too.
        expect(await run({ ...draft, version: 99 })).toMatchObject({
            _tag: 'Err',
            error: {
                _tag: 'SaveConflict',
                expected_version: 2,
                actual_version: 99,
            },
        })
    })

    it('planExists (the page status probe) is false for an unknown or malformed id', async () => {
        const env = fakeAppEnv()
        const exists = async (raw: unknown) =>
            (await callProgram(planExistsProgram(raw), { env })).result
        expect(await exists('voltar-main')).toEqual({ _tag: 'Ok', value: true })
        expect(await exists('nope')).toEqual({ _tag: 'Ok', value: false })
        expect(await exists('')).toEqual({ _tag: 'Ok', value: false })
    })
})
