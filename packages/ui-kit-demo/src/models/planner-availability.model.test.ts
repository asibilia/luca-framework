import { messageForOutcome } from '@alecsibilia/ui-kit/logic'
import { story } from '@alecsibilia/ui-kit/test'
import type { QueryOutcome } from '@alecsibilia/ui-kit/view'
import { describe, expect, it } from 'bun:test'

import {
    initialPlanModel,
    planBase,
    plannerListens,
    shownSlots,
    shownVersion,
    slotBadge,
    updatePlan,
} from './planner.model.ts'

import type { GearPlan } from '../schemas/planner.schema.ts'

const samplePlan: GearPlan = {
    plan_id: 'voltar-main',
    character_name: 'Voltar',
    version: 1,
    slots: {
        head: 'helm-stormcaller',
        chest: 'chest-cyclone',
        weapon: 'wep-claw-chromaggus',
        trinket: 'trinket-neltharion',
    },
    dps: 1291,
    saved_at: Date.UTC(2026, 11, 4, 12, 0, 0),
    latency_ms: 700,
}

const base = planBase(samplePlan)

const remove = (slot: 'head' | 'chest' | 'weapon' | 'trinket') =>
    ({ _tag: 'SlotRemoved', slot, base }) as const

describe('planner availability (Way 2: character query outcomes -> planner Messages)', () => {
    it('goes Blocked on CharacterUnavailable, updates the same Blocked state on repeats, and returns on CharacterAvailable', () => {
        story(updatePlan, initialPlanModel)
            .expectModel((m) =>
                expect(m.availability).toEqual({ _tag: 'Available' })
            )
            .send({
                _tag: 'CharacterUnavailable',
                reason: 'CharacterNotFound',
                detail: 'Character profile "voltar-ghost-1" was not found.',
            })
            .expectModel((m) =>
                expect(m.availability).toEqual({
                    _tag: 'Blocked',
                    reason: 'CharacterNotFound',
                    detail: 'Character profile "voltar-ghost-1" was not found.',
                    failures: 1,
                })
            )
            .expectCommands([])
            // A second failure while blocked is a same-tag field update
            .send({
                _tag: 'CharacterUnavailable',
                reason: 'CharacterNotFound',
                detail: 'Character profile "voltar-ghost-2" was not found.',
            })
            .expectModel((m) => {
                expect(m.availability._tag).toBe('Blocked')
                if (m.availability._tag === 'Blocked') {
                    expect(m.availability.failures).toBe(2)
                    expect(m.availability.detail).toContain('voltar-ghost-2')
                }
            })
            .send({ _tag: 'CharacterAvailable' })
            .expectModel((m) =>
                expect(m.availability).toEqual({ _tag: 'Available' })
            )
            .expectCommands([])
    })

    it('treats CharacterAvailable while already Available as a no-op (same model object)', () => {
        const init = initialPlanModel
        const s = story(updatePlan, init).send({ _tag: 'CharacterAvailable' })
        expect(s.model()).toBe(init)
        expect(s.lastCommands()).toEqual([])
    })

    it('keeps slots, DPS and save state while blocked', () => {
        story(updatePlan, initialPlanModel)
            .send(remove('trinket'))
            .send({
                _tag: 'CharacterUnavailable',
                reason: 'Unexpected',
                detail: 'x',
            })
            .send({ _tag: 'CharacterAvailable' })
            .expectModel((m) => {
                expect(shownSlots(m, samplePlan).trinket).toBeNull()
                expect(m.saveState._tag).toBe('Dirty')
                expect(slotBadge(m, samplePlan, 'trinket')).toEqual({
                    label: 'Empty Slot',
                    tone: 'neutral',
                })
            })
    })

    it('plannerListens maps character outcomes to planner Messages, keyed by registry id + query', () => {
        const character = (outcome: QueryOutcome) => ({
            queryId: 'planner/character',
            inputKey: '"voltar-main"',
            outcome,
        })
        expect(
            messageForOutcome({
                listens: plannerListens,
                event: character({
                    _tag: 'Failed',
                    error: {
                        _tag: 'CharacterNotFound',
                        characterId: 'x',
                        message: 'nope',
                    } as never,
                }),
            })
        ).toEqual({
            _tag: 'CharacterUnavailable',
            reason: 'CharacterNotFound',
            detail: 'nope',
        })
        expect(
            messageForOutcome({
                listens: plannerListens,
                event: character({
                    _tag: 'Failed',
                    error: {
                        _tag: 'Unexpected',
                        message: 'Something went wrong.',
                    } as never,
                }),
            })
        ).toEqual({
            _tag: 'CharacterUnavailable',
            reason: 'Unexpected',
            detail: 'Something went wrong.',
        })
        expect(
            messageForOutcome({
                listens: plannerListens,
                event: character({ _tag: 'Succeeded', value: {} }),
            })
        ).toEqual({ _tag: 'CharacterAvailable' })
        // Queries the planner does not listen to produce no Message
        expect(
            messageForOutcome({
                listens: plannerListens,
                event: {
                    queryId: 'planner/simStats',
                    inputKey: '',
                    outcome: { _tag: 'Succeeded', value: {} },
                },
            })
        ).toBeUndefined()
        // Another registry's query with the same name never matches
        expect(
            messageForOutcome({
                listens: plannerListens,
                event: {
                    queryId: 'other/character',
                    inputKey: '"voltar-main"',
                    outcome: { _tag: 'Succeeded', value: {} },
                },
            })
        ).toBeUndefined()
    })

    it('drops a saved draft once the refetched plan query caught up (query data is truth)', () => {
        const saved = {
            ...samplePlan,
            version: 2,
            dps: 1165,
            slots: { ...samplePlan.slots, head: null },
        }
        // Saved, not yet refetched: the draft stays on screen (no flicker back to v1)
        const afterSave = story(updatePlan, initialPlanModel)
            .send(remove('head'))
            .send({ _tag: 'SaveRequested' })
            .send({
                _tag: 'SaveFinished',
                result: { _tag: 'Ok', value: saved },
            })
            .expectModel((m) => {
                expect(m.saveState._tag).toBe('Clean')
                expect(m.draft._tag).toBe('Editing')
                expect(shownSlots(m, samplePlan).head).toBeNull()
                expect(shownVersion(m, samplePlan)).toBe('v2')
            })
        // An older refetch (still v1) changes nothing
        afterSave
            .send({ _tag: 'PlanRefetched', plan: samplePlan })
            .expectModel((m) => expect(m.draft._tag).toBe('Editing'))
            // The refetch with v2 lands: back to showing the query
            .send({ _tag: 'PlanRefetched', plan: saved })
            .expectModel((m) => {
                expect(m.draft).toEqual({ _tag: 'None' })
                expect(shownSlots(m, saved)).toBe(saved.slots)
            })
        // Dirty edits are never dropped by a refetch
        story(updatePlan, initialPlanModel)
            .send(remove('head'))
            .send({ _tag: 'PlanRefetched', plan: saved })
            .expectModel((m) => {
                expect(m.draft._tag).toBe('Editing')
                expect(m.saveState._tag).toBe('Dirty')
            })
    })
})
