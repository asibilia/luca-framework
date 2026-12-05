import { definePageModel } from '@alecsibilia/ui-kit/logic'

import { createPlanCommands } from '../commands/planner.commands.ts'
import { formatClock } from '../models/format.model.ts'
import {
    initialTraceModel,
    updateTrace,
} from '../models/planner-trace.model.ts'
import {
    describePlanCommand,
    describePlanMessage,
    initialPlanModel,
    plannerListens,
    updatePlan,
} from '../models/planner.model.ts'

/**
 * The Message & Command trace, a page model: the planner page model records
 * into it (`onTrace`), the trace island shows it.
 */
export const tracePage = definePageModel({
    name: 'trace',
    // The trace follows the planner across client navigation (`/` <-> the plan page).
    persist: true,
    init: initialTraceModel,
    update: updateTrace,
})

/**
 * The planner's drafts and save state, a page model shared by two islands:
 * the planner (edits, saves) and the trace (shows its save state next to
 * every Message it recorded). One instance per page, so both islands read
 * the same fine-grained state.
 */
export const plannerPage = definePageModel({
    name: 'planner',
    // Unsaved edits and the save state survive client navigation between
    // `/` and the plan page (drafts are keyed by plan id, so another plan
    // never sees them); the planner island hydrates against `init`, then
    // shows the carried-over draft.
    persist: true,
    init: initialPlanModel,
    update: updatePlan,
    commands: createPlanCommands(),
    listens: plannerListens,
    onTrace: (entry, peers) =>
        peers.send(tracePage, {
            _tag: 'Recorded',
            time: formatClock(entry.at),
            message: describePlanMessage(entry.message),
            commands: entry.commands.map(describePlanCommand),
        }),
})
