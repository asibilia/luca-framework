import type { CommandHandlers } from '@alecsibilia/ui-kit/logic'

import type { PlanCommand, PlanMessage } from '../models/planner.model.ts'
import { plannerMutations } from '../mutations/planner.mutations.ts'

/** The mutation registry the handlers use (a fake one in tests). */
export interface PlannerApi {
    readonly mutations: typeof plannerMutations
}

/**
 * Command handlers of the planner. `PersistDraft` runs the registered
 * `saveDraft` mutation: the result returns as a Message and, on success,
 * the kit refetches the plan query (`invalidates`).
 */
export function createPlanCommands(
    api: PlannerApi = { mutations: plannerMutations }
): CommandHandlers<PlanCommand, PlanMessage> {
    return {
        PersistDraft: (cmd, ctx) => {
            // Undecided result: `update` (SaveFinished) decides success vs failure.
            ctx.mutate({
                mutation: api.mutations.saveDraft,
                input: {
                    plan_id: cmd.plan_id,
                    version: cmd.version,
                    slots: cmd.slots,
                },
                toMessage: (result) => ({ _tag: 'SaveFinished', result }),
            })
        },

        DebounceAutosave: (cmd, ctx) => {
            ctx.debounce({
                key: 'autosave',
                ms: cmd.delayMs,
                fn: () => {
                    ctx.send({ _tag: 'AutosaveTriggered' })
                },
            })
        },

        CancelAutosave: (_cmd, ctx) => {
            ctx.cancel('autosave')
        },

        DebounceToastClear: (cmd, ctx) => {
            ctx.debounce({
                key: 'toast-clear',
                ms: cmd.delayMs,
                fn: () => {
                    ctx.send({ _tag: 'ToastDismissed' })
                },
            })
        },

        CancelToastClear: (_cmd, ctx) => {
            ctx.cancel('toast-clear')
        },
    }
}
