import { formatClock } from './format.model.ts'
import { DEMO_PLAN_ID } from './shell.model.ts'

import type { DpsSourceRow } from '../lib/gear-catalog.ts'
import { planRoom } from '../live-rooms.ts'

/** The demo plan's live room: `/` edits the same plan as `/plans/voltar-main`. */
export const demoPlanRoom = planRoom(DEMO_PLAN_ID)

/** Header badge: when the SSR shell was rendered (epoch ms, formatted in UTC). */
export function shellRenderedLabel(renderedAtMs: number): string {
    return `Shell rendered at ${formatClock(renderedAtMs)}`
}

/** Total DPS of the breakdown rows (the islands' baseline). */
export function totalBreakdownDps(rows: readonly DpsSourceRow[]): number {
    return rows.reduce((sum, row) => sum + row.dps, 0)
}
