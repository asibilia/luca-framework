import { hrefFor, type HeadSpec } from '@alecsibilia/ui-kit/logic'
import type { Selection, TabItem } from '@alecsibilia/ui-kit/ui'

import { formatClock } from './format.model.ts'
import {
    to,
    type AppPaths,
    type PathRoute,
    type PlanTab,
    type Route,
} from './shell.model.ts'

import { dpsBarChart, type DpsBarChart } from '../lib/dps-bar-chart.ts'
import {
    GEAR_SLOT_LABELS,
    GEAR_SLOTS,
    ITEM_BY_ID,
    type GearSlot,
} from '../lib/gear-catalog.ts'
import { planNotesDoc, planRoom } from '../live-rooms.ts'
import type { GearPlan } from '../schemas/planner.schema.ts'

/**
 * Selectors for `/plans/:planId?tab=gear|stats`. The page has no model of
 * its own: the route (params, search) arrives as data from the route
 * model, the plan from `<Query>`, and a tab click is a `Navigated` Message
 * to the route model (the URL changes; Back returns to the last tab).
 */

/** This page's route (narrowed by the route table). */
export type PlanDetailRoute = Extract<Route, { readonly _tag: 'PlanDetail' }>

/** Which tab body to render (a tagged value for `<Match>`). */
export type PlanTabView = { readonly _tag: 'Gear' } | { readonly _tag: 'Stats' }

const TABS: ReadonlyArray<{ readonly tab: PlanTab; readonly label: string }> = [
    { tab: 'gear', label: 'Gear (edit)' },
    { tab: 'stats', label: 'Stats' },
]

export interface PlanTabItem extends TabItem {
    readonly to: PathRoute
}

/** The tab links (real URLs, so tabs work without JS and deep-link). */
export function planTabs(
    route: PlanDetailRoute,
    paths: AppPaths
): readonly PlanTabItem[] {
    return TABS.map(({ tab, label }) => {
        const target = to.planDetail(route.params.planId, tab)
        const active: Selection =
            route.search.tab === tab ? 'Active' : 'Inactive'
        return {
            id: tab,
            label,
            to: target,
            href: hrefFor({ table: paths, route: target }),
            active,
            testId: `plan-tab-${tab}`,
        }
    })
}

export function planTabView(route: PlanDetailRoute): PlanTabView {
    return route.search.tab === 'stats' ? { _tag: 'Stats' } : { _tag: 'Gear' }
}

export function planTitle(route: PlanDetailRoute): string {
    return `Plan · ${route.params.planId}`
}

/**
 * The page's head once the plan is in (the kit's `<Head>`, inside the
 * plan's `<Query ok>`): names the character and the DPS, and describes the
 * loadout as a schema.org `ItemList`. The route's own head (from the URL)
 * keeps the canonical (`/plans/<id>`, no `?tab=`).
 */
export function planHead(route: PlanDetailRoute, plan: GearPlan): HeadSpec {
    const equipped = GEAR_SLOTS.flatMap((slot) => {
        const itemId = plan.slots[slot]
        const item = itemId === null ? undefined : ITEM_BY_ID[itemId]
        return item === undefined
            ? []
            : [{ slot: GEAR_SLOT_LABELS[slot], name: item.name }]
    })
    return {
        title: `${plan.character_name}'s gear plan (${route.params.planId})`,
        description: `${plan.character_name}'s saved loadout, revision ${plan.version}: ${equipped.length} of ${GEAR_SLOTS.length} slots equipped, ${plan.dps} projected DPS.`,
        jsonLd: [
            {
                '@type': 'ItemList',
                name: `${plan.character_name}'s gear plan`,
                numberOfItems: equipped.length,
                itemListElement: equipped.map((entry, i) => ({
                    '@type': 'ListItem',
                    position: i + 1,
                    name: `${entry.slot}: ${entry.name}`,
                })),
            },
        ],
    }
}

export interface SlotStatRow {
    readonly id: GearSlot
    readonly slot: string
    readonly item: string
    readonly dps: string
}

/** One row per gear slot of the saved plan (server truth; the stats tab is read-only). */
export function planStatRows(plan: GearPlan): readonly SlotStatRow[] {
    return GEAR_SLOTS.map((slot) => {
        const id = plan.slots[slot]
        const item = id === null ? undefined : ITEM_BY_ID[id]
        return {
            id: slot,
            slot: GEAR_SLOT_LABELS[slot],
            item: item ? item.name : 'Empty',
            dps: item ? `+${item.dps}` : '0',
        }
    })
}

/** A slot's row in the saved plan's DPS chart (its data table). */
export interface SlotDpsRow {
    readonly id: GearSlot
    readonly slot: string
    readonly item: string
    readonly dps: number
}

/** The saved plan's DPS chart: one bar per gear slot, the DPS its item adds. */
export interface PlanDpsChart {
    readonly rows: readonly SlotDpsRow[]
    readonly geometry: DpsBarChart
}

/**
 * The saved plan as a `/ui/chart` bar chart (the Stats tab draws it inside
 * the plan's `<Query ok>`, at zero JS). An empty slot is a zero bar.
 */
export function planDpsChart(plan: GearPlan): PlanDpsChart {
    const rows = GEAR_SLOTS.map((slot): SlotDpsRow => {
        const id = plan.slots[slot]
        const item = id === null ? undefined : ITEM_BY_ID[id]
        return {
            id: slot,
            slot: GEAR_SLOT_LABELS[slot],
            item: item ? item.name : 'Empty',
            dps: item ? item.dps : 0,
        }
    })
    return {
        rows,
        geometry: dpsBarChart({
            bars: rows.map((row) => ({
                id: row.id,
                label: row.slot,
                dps: row.dps,
            })),
            series: 's1',
        }),
    }
}

export function planSavedLabel(plan: GearPlan): string {
    return `v${plan.version} · saved ${formatClock(plan.saved_at)}`
}

/** The plan's live room: presence, cursors (the `plan` type declares `cursors: true`) and the notes doc. */
export function planRoomOf(route: PlanDetailRoute) {
    return planRoom(route.params.planId)
}

/** The plan's collaborative notes doc (props of the notes island's editor). */
export function planNotesDocOf(route: PlanDetailRoute) {
    return planNotesDoc(route.params.planId)
}
