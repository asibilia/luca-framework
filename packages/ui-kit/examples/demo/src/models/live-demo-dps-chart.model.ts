import type { DpsSourceRow } from '../lib/gear-catalog.ts'

export type CategoryFilter = 'All' | DpsSourceRow['category']

export const CATEGORY_FILTERS: readonly CategoryFilter[] = [
    'All',
    'Spells',
    'Procs',
    'Consumables',
]

export type FilterMsg = {
    readonly _tag: 'Selected'
    readonly filter: CategoryFilter
}

export function updateFilter(
    _state: CategoryFilter,
    msg: FilterMsg
): CategoryFilter {
    return msg.filter
}

export function visibleRows(
    rows: readonly DpsSourceRow[],
    filter: CategoryFilter
): readonly DpsSourceRow[] {
    return filter === 'All'
        ? rows
        : rows.filter((row) => row.category === filter)
}

export function filteredDps(
    rows: readonly DpsSourceRow[],
    filter: CategoryFilter
): number {
    return visibleRows(rows, filter).reduce((sum, row) => sum + row.dps, 0)
}

export function sharePctLabel(part: number, total: number): string {
    return `${Math.round((part / Math.max(1, total)) * 100)}%`
}

export function filterButtonVariant(
    active: CategoryFilter,
    candidate: CategoryFilter
): 'primary' | 'default' {
    return active === candidate ? 'primary' : 'default'
}

/** Bars for the visible rows (the chart's JSX only reads this). */
export function chartBars(
    rows: readonly DpsSourceRow[],
    filter: CategoryFilter
): readonly {
    readonly id: string
    readonly label: string
    readonly value: number
    readonly unit: string
}[] {
    return visibleRows(rows, filter).map((row) => ({
        id: row.id,
        label: row.ability,
        value: row.dps,
        unit: ' dps',
    }))
}

/** How many sources the current filter shows. */
export function visibleCount(
    rows: readonly DpsSourceRow[],
    filter: CategoryFilter
): number {
    return visibleRows(rows, filter).length
}
