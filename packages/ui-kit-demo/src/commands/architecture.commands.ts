import type { CommandHandlers } from '@alecsibilia/ui-kit/logic'

import type {
    ArchitectureCommand,
    ArchitectureMsg,
} from '../models/architecture.model.ts'
import { architectureMutations } from '../mutations/architecture.mutations.ts'

/** The mutation registry the handlers use (a fake one in tests). */
export interface ArchitectureApi {
    readonly mutations: typeof architectureMutations
}

/**
 * Handlers for the architecture page's app Commands: the feedback mutation
 * and the toast timer. Local drafts, notes and scrolling are kit Commands
 * (`StorageRead` / `StorageWrite` / `ScrollToTop`) returned by `update`; the
 * kit runs them, so they need no handler here.
 */
export function createArchitectureCommands(
    api: ArchitectureApi = { mutations: architectureMutations }
): CommandHandlers<ArchitectureCommand, ArchitectureMsg> {
    return {
        SubmitFeedback: (cmd, ctx) => {
            // Undecided result: `update` (SubmitFinished) decides success vs failure.
            ctx.mutate({
                mutation: api.mutations.submitFeedback,
                input: cmd.payload,
                toMessage: (result) => ({
                    _tag: 'SubmitFinished',
                    result,
                }),
            })
        },

        DebounceToastClear: (cmd, ctx) => {
            ctx.debounce({
                key: 'arch-toast',
                ms: cmd.delayMs,
                fn: () => {
                    ctx.send({ _tag: 'ToastDismissed' })
                },
            })
        },

        CancelToastClear: (_cmd, ctx) => {
            ctx.cancel('arch-toast')
        },
    }
}
