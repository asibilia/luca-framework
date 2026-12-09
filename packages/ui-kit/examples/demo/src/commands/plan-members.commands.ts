import type { CommandHandlers } from '@alecsibilia/ui-kit/logic'

import type {
    PlanMembersCommand,
    PlanMembersMsg,
} from '../models/plan-members.model.ts'
import { planCollabMutations } from '../mutations/plan-collab.mutations.ts'

/** The mutation registry the handlers use (a fake one in tests). */
export interface PlanMembersApi {
    readonly mutations: typeof planCollabMutations
}

const REAL: PlanMembersApi = { mutations: planCollabMutations }

/** Invite: runs `planCollab/invite`; the result returns as `InviteFinished` (decided in `update`). */
export function createPlanMembersCommands(
    api: PlanMembersApi = REAL
): CommandHandlers<PlanMembersCommand, PlanMembersMsg> {
    return {
        SubmitInvite: (cmd, ctx) => {
            ctx.mutate({
                mutation: api.mutations.invite,
                input: cmd.input,
                toMessage: (result) => ({
                    _tag: 'InviteFinished',
                    result,
                }),
            })
        },
    }
}
