import { describe, expect, it } from 'bun:test'

import { planHead, type PlanDetailRoute } from './plan-detail.model.ts'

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
})
