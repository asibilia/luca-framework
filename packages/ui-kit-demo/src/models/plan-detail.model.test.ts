import { describe, expect, it } from 'bun:test'

import {
    planDpsChart,
    planHead,
    type PlanDetailRoute,
} from './plan-detail.model.ts'

import type { GearPlan } from '../schemas/planner.schema.ts'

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

describe('plan-detail.model', () => {
    it("planHead: the plan page's head from its data (title, description, ItemList)", () => {
        const route: PlanDetailRoute = {
            _tag: 'PlanDetail',
            params: { planId: 'voltar-main' },
            search: { tab: 'gear' },
        }
        const head = planHead(route, plan)
        expect(head.title).toBe("Voltar's gear plan (voltar-main)")
        expect(head.description).toBe(
            "Voltar's saved loadout, revision 3: 2 of 4 slots equipped, 900 projected DPS."
        )
        expect(head.jsonLd?.[0]).toMatchObject({
            '@type': 'ItemList',
            numberOfItems: 2,
        })
    })

    it('planDpsChart: one row and one s1 bar per gear slot; an empty slot is Empty, 0 dps and a zero-height bar', () => {
        const { rows, geometry } = planDpsChart(plan)
        expect(rows).toEqual([
            {
                id: 'head',
                slot: 'Head',
                item: "Stormcaller's Diadem",
                dps: 142,
            },
            { id: 'chest', slot: 'Chest', item: 'Empty', dps: 0 },
            {
                id: 'weapon',
                slot: 'Main Hand',
                item: 'Claw of Chromaggus',
                dps: 248,
            },
            { id: 'trinket', slot: 'Trinket', item: 'Empty', dps: 0 },
        ])
        expect(geometry.bars).toMatchObject([
            { id: 'head:dps', series: 's1' },
            {
                id: 'chest:dps',
                series: 's1',
                y: geometry.barAxisAt,
                height: 0,
            },
            { id: 'weapon:dps', series: 's1' },
            {
                id: 'trinket:dps',
                series: 's1',
                y: geometry.barAxisAt,
                height: 0,
            },
        ])
        expect(geometry.barTicks).toMatchObject([
            { id: 'head', label: 'Head' },
            { id: 'chest', label: 'Chest' },
            { id: 'weapon', label: 'Main Hand' },
            { id: 'trinket', label: 'Trinket' },
        ])
    })

    it('planDpsChart: the value axis tops out at a round number above the largest DPS', () => {
        const { geometry } = planDpsChart(plan)
        // The largest DPS is 248: the axis runs 0 to 500, a tick every 200.
        expect(geometry.valueTicks).toMatchObject([
            { label: '0', at: geometry.barAxisAt },
            { label: '200' },
            { label: '400' },
        ])
        const weapon = geometry.bars.find((bar) => bar.id === 'weapon:dps')
        const topTick = geometry.valueTicks.at(-1)
        // SVG y grows downward: the 400 tick is above the tallest bar's top.
        expect(topTick?.at).toBeLessThan(weapon?.y ?? Number.NaN)
    })
})
