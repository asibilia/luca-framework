import { matchTag } from '@alecsibilia/ui-kit/logic'
import type { Tone } from '@alecsibilia/ui-kit/ui'

import type { UpgradeCandidate } from '../lib/gear-catalog.ts'

export type PriorityFilter = 'All' | 'BiS' | 'High'

export const PRIORITY_FILTERS: readonly PriorityFilter[] = [
    'All',
    'BiS',
    'High',
]

export interface ExplorerModel {
    readonly selectedId: string
    readonly priorityFilter: PriorityFilter
}

export type ExplorerMsg =
    | { readonly _tag: 'CandidateSelected'; readonly id: string }
    | { readonly _tag: 'PriorityFiltered'; readonly filter: PriorityFilter }

export const initialExplorerModel: ExplorerModel = {
    selectedId: '',
    priorityFilter: 'All',
}

export function updateExplorer(
    model: ExplorerModel,
    msg: ExplorerMsg
): ExplorerModel {
    return matchTag(msg, {
        CandidateSelected: ({ id }) => ({ ...model, selectedId: id }),
        PriorityFiltered: ({ filter }) => ({
            ...model,
            priorityFilter: filter,
        }),
    })
}

export function filteredCandidates(
    model: ExplorerModel,
    candidates: readonly UpgradeCandidate[]
): readonly UpgradeCandidate[] {
    return model.priorityFilter === 'All'
        ? candidates
        : candidates.filter((c) => c.priority === model.priorityFilter)
}

/** Everything the explorer shows about the selected (or first) candidate. */
export interface SelectionView {
    readonly id: string
    readonly itemName: string
    readonly bossHint: string
    readonly priority: string
    readonly slotHint: string
    readonly dpsGain: number
    readonly projectedDps: number
    readonly withLabel: string
}

export function selectionView(
    model: ExplorerModel,
    candidates: readonly UpgradeCandidate[],
    baselineDps: number
): SelectionView {
    const selected =
        candidates.find((c) => c.id === model.selectedId) ?? candidates[0]
    if (!selected) {
        return {
            id: '',
            itemName: '—',
            bossHint: 'Boss: — (0% drop)',
            priority: '—',
            slotHint: 'Slot: —',
            dpsGain: 0,
            projectedDps: baselineDps,
            withLabel: 'With Upgrade',
        }
    }
    return {
        id: selected.id,
        itemName: selected.itemName,
        bossHint: `Boss: ${selected.boss} (${selected.dropChancePct}% drop)`,
        priority: selected.priority,
        slotHint: `Slot: ${selected.slot}`,
        dpsGain: selected.dpsGain,
        projectedDps: baselineDps + selected.dpsGain,
        withLabel: `With ${selected.itemName}`,
    }
}

export function choiceVariant(
    active: string,
    candidate: string
): 'primary' | 'default' {
    return active === candidate ? 'primary' : 'default'
}

/** Badge tone for an upgrade's priority tier (also used by the SSR fallback table). */
export function priorityTone(priority: UpgradeCandidate['priority']): Tone {
    return priority === 'BiS' ? 'success' : 'info'
}
