import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import {
    AUTOSAVE_DELAY_MS,
    initialPlanModel,
    isSlotEmpty,
    planBase,
    shownDps,
    shownSlots,
    shownVersion,
    TOAST_CLEAR_DELAY_MS,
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

const equip = (slot: 'head' | 'chest' | 'weapon' | 'trinket', itemId: string) =>
    ({ _tag: 'SlotEquipped', slot, itemId, base }) as const

const remove = (slot: 'head' | 'chest' | 'weapon' | 'trinket') =>
    ({ _tag: 'SlotRemoved', slot, base }) as const

describe('planner.model (drafts over the plan query; pure 0ms story tests)', () => {
    it("starts with no draft: the view shows the query's plan as is (never seeded from it)", () => {
        expect(initialPlanModel.draft).toEqual({ _tag: 'None' })
        expect(shownSlots(initialPlanModel, samplePlan)).toBe(samplePlan.slots)
        expect(shownDps(initialPlanModel, samplePlan)).toBe(samplePlan.dps)
        expect(shownVersion(initialPlanModel, samplePlan)).toBe('v1')
    })

    it('equips and removes gear on a draft, recalculates DPS, and schedules debounced autosave', () => {
        story(updatePlan, initialPlanModel)
            .send(equip('weapon', 'wep-wraith-blade'))
            .expectModel((m) => {
                expect(shownSlots(m, samplePlan).weapon).toBe(
                    'wep-wraith-blade'
                )
                expect(shownDps(m, samplePlan)).toBe(1339) // +48 DPS over Claw of Chromaggus
                expect(m.saveState._tag).toBe('Dirty')
            })
            .expectCommands([
                { _tag: 'DebounceAutosave', delayMs: AUTOSAVE_DELAY_MS },
            ])
            // Equipping the exact same item again is a no-op
            .send(equip('weapon', 'wep-wraith-blade'))
            .expectCommands([])
            .send(remove('trinket'))
            .expectModel((m) => {
                expect(shownSlots(m, samplePlan).trinket).toBeNull()
                expect(shownDps(m, samplePlan)).toBe(1213) // -126 DPS
                expect(m.saveState._tag).toBe('Dirty')
            })
            .expectCommands([
                { _tag: 'DebounceAutosave', delayMs: AUTOSAVE_DELAY_MS },
            ])
    })

    it('guards SaveRequested when Clean or already SavingCurrent', () => {
        story(updatePlan, initialPlanModel)
            .send({ _tag: 'SaveRequested' })
            .expectModel((m) => expect(m.saveState._tag).toBe('Clean'))
            .expectCommands([])
            .send(equip('head', 'helm-earthshatter'))
            .send({ _tag: 'SaveRequested' })
            .expectModel((m) => expect(m.saveState._tag).toBe('SavingCurrent'))
            .expectCommands([
                { _tag: 'CancelAutosave' },
                {
                    _tag: 'PersistDraft',
                    plan_id: 'voltar-main',
                    version: 1,
                    slots: {
                        head: 'helm-earthshatter',
                        chest: 'chest-cyclone',
                        weapon: 'wep-claw-chromaggus',
                        trinket: 'trinket-neltharion',
                    },
                },
            ])
            // Second SaveRequested while in flight is ignored
            .send({ _tag: 'SaveRequested' })
            .expectCommands([])
    })

    it('handles SavingStale race cleanly by rescheduling autosave after SaveFinished(Ok)', () => {
        story(updatePlan, initialPlanModel)
            .send(equip('head', 'helm-earthshatter'))
            .send({ _tag: 'AutosaveTriggered' })
            .expectModel((m) => expect(m.saveState._tag).toBe('SavingCurrent'))
            // User edits while save is still in flight
            .send(equip('chest', 'chest-skyfury'))
            .expectModel((m) => {
                expect(m.saveState._tag).toBe('SavingStale')
                expect(shownSlots(m, samplePlan).chest).toBe('chest-skyfury')
            })
            .expectCommands([])
            // Earlier save completes -> must stay Dirty and reschedule autosave!
            .send({
                _tag: 'SaveFinished',
                result: {
                    _tag: 'Ok',
                    value: {
                        ...samplePlan,
                        version: 2,
                        saved_at: Date.UTC(2026, 11, 4, 12, 0, 5),
                        dps: 1317,
                    },
                },
            })
            .expectModel((m) => {
                // The saved revision came from the mutation result (a Message).
                expect(shownVersion(m, samplePlan)).toBe('v2')
                expect(m.saveState._tag).toBe('Dirty')
                expect(m.toast._tag).toBe('Saved')
            })
            .expectCommands([
                { _tag: 'DebounceAutosave', delayMs: AUTOSAVE_DELAY_MS },
                { _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS },
            ])
            // The next save is based on v2
            .send({ _tag: 'AutosaveTriggered' })
            .expectCommands([
                { _tag: 'CancelAutosave' },
                expect.objectContaining({
                    _tag: 'PersistDraft',
                    version: 2,
                }) as never,
            ])
    })

    it('decides a failed SaveFinished in update (typed error -> its message) and handles ToastDismissed', () => {
        story(updatePlan, initialPlanModel)
            .send(remove('head'))
            .send({ _tag: 'SaveRequested' })
            .send({
                _tag: 'SaveFinished',
                result: {
                    _tag: 'Err',
                    error: {
                        _tag: 'PlanNotFound',
                        plan_id: 'voltar-main',
                        message: 'No plan voltar-main',
                    },
                },
            })
            .expectModel((m) => {
                expect(m.saveState._tag).toBe('Dirty')
                expect(m.toast).toEqual({
                    _tag: 'Error',
                    message: 'No plan voltar-main',
                })
            })
            .expectCommands([
                { _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS },
            ])
            .send({ _tag: 'ToastDismissed' })
            .expectModel((m) => expect(m.toast._tag).toBe('Hidden'))
            .expectCommands([{ _tag: 'CancelToastClear' }])
            // A thrown / network failure arrives as Unexpected and is decided the same way
            .send({ _tag: 'SaveRequested' })
            .send({
                _tag: 'SaveFinished',
                result: {
                    _tag: 'Err',
                    error: {
                        _tag: 'Unexpected',
                        message: 'Something went wrong.',
                    },
                },
            })
            .expectModel((m) =>
                expect(m.toast).toEqual({
                    _tag: 'Error',
                    message: 'Something went wrong.',
                })
            )
    })

    it('on SaveConflict keeps the edits, refetches, and rebases them on top of the newer server plan', () => {
        // Someone else saved v2 with a new chest; this tab removed the head on v1.
        const theirs: GearPlan = {
            ...samplePlan,
            version: 2,
            slots: { ...samplePlan.slots, chest: 'chest-skyfury' },
            saved_at: samplePlan.saved_at + 60_000,
        }
        story(updatePlan, initialPlanModel)
            .send(remove('head'))
            .send({ _tag: 'SaveRequested' })
            .send({
                _tag: 'SaveFinished',
                result: {
                    _tag: 'Err',
                    error: {
                        _tag: 'SaveConflict',
                        plan_id: 'voltar-main',
                        expected_version: 1,
                        actual_version: 2,
                        message: 'Stale plan version v1',
                    },
                },
            })
            .expectModel((m) => {
                expect(m.saveState).toEqual({
                    _tag: 'Rebasing',
                    actual_version: 2,
                })
                expect(m.toast._tag).toBe('Notice')
                // The edit is still on screen
                expect(isSlotEmpty(m, samplePlan, 'head')).toBe(true)
            })
            .expectCommands([
                { _tag: 'CancelAutosave' },
                {
                    _tag: 'Refetch',
                    queryId: 'planner/plan',
                    inputKey: '"voltar-main"',
                },
            ])
            // Edits while rebasing stay on the draft (no autosave yet)
            .send(equip('weapon', 'wep-wraith-blade'))
            .expectCommands([])
            // A stale refetch (still v1) does nothing
            .send({ _tag: 'PlanRefetched', plan: samplePlan })
            .expectModel((m) => expect(m.saveState._tag).toBe('Rebasing'))
            // The newer plan arrives: my edits on top of it, then save again
            .send({ _tag: 'PlanRefetched', plan: theirs })
            .expectModel((m) => {
                expect(m.saveState._tag).toBe('Dirty')
                expect(m.draft._tag).toBe('Editing')
                expect(shownSlots(m, theirs)).toEqual({
                    head: null,
                    chest: 'chest-skyfury',
                    weapon: 'wep-wraith-blade',
                    trinket: 'trinket-neltharion',
                })
                expect(shownVersion(m, theirs)).toBe('v2')
                expect(m.toast).toEqual({
                    _tag: 'Notice',
                    message:
                        'Your 2 edit(s) are on top of v2 (kept 1 newer server change(s)). Saving again...',
                })
            })
            .expectCommands([
                { _tag: 'DebounceAutosave', delayMs: AUTOSAVE_DELAY_MS },
                { _tag: 'DebounceToastClear', delayMs: TOAST_CLEAR_DELAY_MS },
            ])
            .send({ _tag: 'AutosaveTriggered' })
            .expectCommands([
                { _tag: 'CancelAutosave' },
                expect.objectContaining({
                    _tag: 'PersistDraft',
                    version: 2,
                }) as never,
            ])
    })

    it('on SaveConflict drops the draft when the newer server plan already has the edits', () => {
        const theirs: GearPlan = {
            ...samplePlan,
            version: 3,
            slots: { ...samplePlan.slots, head: null },
        }
        story(updatePlan, initialPlanModel)
            .send(remove('head'))
            .send({ _tag: 'SaveRequested' })
            .send({
                _tag: 'SaveFinished',
                result: {
                    _tag: 'Err',
                    error: {
                        _tag: 'SaveConflict',
                        plan_id: 'voltar-main',
                        expected_version: 1,
                        actual_version: 3,
                        message: 'Stale',
                    },
                },
            })
            .send({ _tag: 'PlanRefetched', plan: theirs })
            .expectModel((m) => {
                expect(m.draft).toEqual({ _tag: 'None' })
                expect(m.saveState._tag).toBe('Clean')
                expect(m.toast).toEqual({
                    _tag: 'Notice',
                    message: 'v3 already has your edits.',
                })
            })
    })

    it("ignores a draft for another plan: the view shows that plan's server data", () => {
        const other = { ...samplePlan, plan_id: 'other-plan' }
        story(updatePlan, initialPlanModel)
            .send(remove('head'))
            .expectModel((m) => {
                expect(shownSlots(m, other)).toBe(other.slots)
                expect(isSlotEmpty(m, other, 'head')).toBe(false)
                expect(isSlotEmpty(m, samplePlan, 'head')).toBe(true)
            })
    })
})
