import {
    matchTag,
    runTask,
    type RunTaskCommand,
} from '@alecsibilia/ui-kit/logic'
import type { Tone } from '@alecsibilia/ui-kit/ui'

import { browserTasks } from '../browser-tasks.ts'
import { dpsBarChart, type DpsBarChart } from '../lib/dps-bar-chart.ts'
import type { UpgradeCandidate } from '../lib/gear-catalog.ts'

export type PriorityFilter = 'All' | 'BiS' | 'High'

export const PRIORITY_FILTERS: readonly PriorityFilter[] = [
    'All',
    'BiS',
    'High',
]

/** The best upgrade by expected gain, ranked in the browser by a browser task. */
export type UpgradeRank =
    | { readonly _tag: 'NotRanked' }
    | { readonly _tag: 'Ranking' }
    | {
          readonly _tag: 'Ranked'
          readonly itemName: string
          readonly expectedGain: number
      }
    | { readonly _tag: 'RankFailed'; readonly message: string }

export interface ExplorerModel {
    readonly selectedId: string
    readonly priorityFilter: PriorityFilter
    readonly rank: UpgradeRank
}

export type ExplorerMsg =
    | { readonly _tag: 'CandidateSelected'; readonly id: string }
    | { readonly _tag: 'PriorityFiltered'; readonly filter: PriorityFilter }
    | {
          readonly _tag: 'RankRequested'
          readonly candidates: readonly UpgradeCandidate[]
      }
    | { readonly _tag: 'RankFinished'; readonly rank: UpgradeRank }

/** The explorer only asks the kit to run its browser task. */
export type ExplorerCommand = RunTaskCommand<ExplorerMsg>

export const initialExplorerModel: ExplorerModel = {
    selectedId: '',
    priorityFilter: 'All',
    rank: { _tag: 'NotRanked' },
}

/** Ranks the candidates in the browser (`runTask`); a new request aborts the older run. */
function rankCandidates(
    candidates: readonly UpgradeCandidate[]
): ExplorerCommand {
    return runTask({
        task: browserTasks.liveDemoUpgradeRank,
        input: {
            candidates: candidates.map((c) => ({
                id: c.id,
                itemName: c.itemName,
                dpsGain: c.dpsGain,
                dropChancePct: c.dropChancePct,
            })),
        },
        key: 'upgrade-rank',
        toMessage: (result): ExplorerMsg => ({
            _tag: 'RankFinished',
            rank: matchTag(result, {
                Ok: ({ value }): UpgradeRank => ({ _tag: 'Ranked', ...value }),
                Err: ({ error }): UpgradeRank => ({
                    _tag: 'RankFailed',
                    message: error.message,
                }),
            }),
        }),
    })
}

export function updateExplorer(
    model: ExplorerModel,
    msg: ExplorerMsg
): readonly [ExplorerModel, readonly ExplorerCommand[]] {
    return matchTag(msg, {
        CandidateSelected: ({ id }) => [{ ...model, selectedId: id }, []],
        PriorityFiltered: ({ filter }) => [
            { ...model, priorityFilter: filter },
            [],
        ],
        RankRequested: ({ candidates }) => [
            { ...model, rank: { _tag: 'Ranking' } },
            [rankCandidates(candidates)],
        ],
        RankFinished: ({ rank }) => [{ ...model, rank }, []],
    })
}

/** What the rank line says. */
export function rankLabel(model: ExplorerModel): string {
    return matchTag(model.rank, {
        NotRanked: () => 'Not ranked yet.',
        Ranking: () => 'Ranking in the browser...',
        Ranked: ({ itemName, expectedGain }) =>
            `Best expected gain: ${itemName} (+${expectedGain} dps per kill)`,
        RankFailed: ({ message }) => message,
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

/** A candidate's row in the upgrade gain chart (its data table). */
export interface UpgradeGainRow {
    readonly id: string
    readonly item: string
    readonly boss: string
    readonly dpsGain: number
}

/** The upgrade gain chart: one bar per candidate, labelled by its boss. */
export interface UpgradeGainChart {
    readonly rows: readonly UpgradeGainRow[]
    readonly geometry: DpsBarChart
}

/**
 * The candidates' DPS gain as a `/ui/chart` bar chart. The live demo page
 * draws it from the saved candidates in the explorer's server fallback;
 * the `visible` explorer island draws it from the candidates its filter
 * shows, so a filter change updates the kept bars in place (keyed by id).
 */
export function upgradeGainChart(
    candidates: readonly UpgradeCandidate[]
): UpgradeGainChart {
    const rows: readonly UpgradeGainRow[] = candidates.map((c) => ({
        id: c.id,
        item: c.itemName,
        boss: c.boss,
        dpsGain: c.dpsGain,
    }))
    return {
        rows,
        geometry: dpsBarChart({
            bars: rows.map((row) => ({
                id: row.id,
                label: row.boss,
                dps: row.dpsGain,
            })),
            series: 's2',
        }),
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
