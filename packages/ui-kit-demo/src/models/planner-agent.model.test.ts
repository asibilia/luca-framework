import {
    agentToolDescriptors,
    routePathsOf,
    runAgentAction,
} from '@alecsibilia/ui-kit/logic'
import { describe, expect, it } from 'bun:test'

import { plannerAgent, type PlanMessage } from './planner.model.ts'
import { navAgent, type RouteMsg } from './shell.model.ts'
import { telemetryAgent } from './telemetry.model.ts'

import { routes } from '../routes.ts'
import type { GearPlan } from '../schemas/planner.schema.ts'

/*
 * The demo's agent actions (draft): what each publishes and the Messages
 * it sends. The kit's input checks and JSON Schemas are tested in the kit.
 */

const plan: GearPlan = {
    plan_id: 'voltar-main',
    character_name: 'Voltar',
    version: 3,
    slots: {
        head: 'helm-stormcaller',
        chest: null,
        weapon: 'wep-claw-chromaggus',
        trinket: null,
    },
    dps: 900,
    saved_at: Date.UTC(2026, 11, 4, 12, 0, 0),
    latency_ms: 80,
}

describe("the demo's agent actions", () => {
    it('the planner publishes each action as planner.<name> with a JSON Schema', () => {
        const tools = agentToolDescriptors({
            panel: 'planner',
            actions: plannerAgent as never,
        })
        expect(tools.map((t) => [t.name, t.effect])).toEqual([
            ['planner.equipItem', 'write'],
            ['planner.removeItem', 'write'],
            ['planner.saveNow', 'write'],
        ])
        expect(tools[1]!.inputSchema).toEqual({
            type: 'object',
            properties: {
                slot: {
                    type: 'string',
                    enum: ['head', 'chest', 'weapon', 'trinket'],
                    description: 'Gear slot to empty',
                },
            },
            required: ['slot'],
            additionalProperties: false,
        })
    })

    it('equipItem sends the same SlotEquipped a click sends (slot from the item, base from the plan on screen)', () => {
        const sent: PlanMessage[] = []
        const result = runAgentAction({
            spec: plannerAgent.equipItem as never,
            raw: { itemId: 'helm-earthshatter' },
            context: plan,
            send: (m: PlanMessage) => sent.push(m),
        })
        expect(result).toEqual({ _tag: 'Sent', message: 'SlotEquipped' })
        expect(sent).toEqual([
            {
                _tag: 'SlotEquipped',
                slot: 'head',
                itemId: 'helm-earthshatter',
                base: {
                    plan_id: 'voltar-main',
                    version: 3,
                    slots: plan.slots,
                    saved_at: plan.saved_at,
                },
            },
        ])
    })

    it('an invalid call sends nothing', () => {
        const sent: unknown[] = []
        const result = runAgentAction({
            spec: plannerAgent.equipItem as never,
            raw: { itemId: '<script>' },
            context: plan,
            send: (m) => sent.push(m),
        })
        expect(result._tag).toBe('Rejected')
        expect(sent).toEqual([])
    })

    it("navigation and telemetry actions send their panel's Messages", () => {
        const nav: RouteMsg[] = []
        runAgentAction({
            spec: navAgent.openPlan as never,
            raw: { planId: 'voltar-main', tab: 'stats' },
            context: undefined,
            send: (m: RouteMsg) => nav.push(m),
        })
        expect(nav).toEqual([
            {
                _tag: 'Navigated',
                to: {
                    _tag: 'PlanDetail',
                    params: { planId: 'voltar-main' },
                    search: { tab: 'stats' },
                },
            },
        ])
        const tele: unknown[] = []
        runAgentAction({
            spec: telemetryAgent.refresh as never,
            raw: {},
            context: undefined,
            send: (m) => tele.push(m),
        })
        expect(tele).toEqual([{ _tag: 'RefreshRequested' }])
        // The route table's paths carry no head (models hold them as data).
        expect(Object.keys(routePathsOf(routes).LiveDemo)).not.toContain('head')
    })
})
