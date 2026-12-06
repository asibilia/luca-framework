import { decodeInput, IdInput } from '@alecsibilia/ui-kit/server'
import { Effect } from 'effect'

import { InvitePlanMemberInputSchema } from '../../schemas/plan-collab.schema.ts'
import { sessions } from '../services/account.services.ts'
import { PlanMembersRepo } from '../services/plan-collab.services.ts'

/** The plan's owner and editors (`PlanNotFound` for an unknown plan). */
export const getPlanMembersProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const planId = yield* decodeInput({ schema: IdInput, what: 'plan id' })(
            raw
        )
        return yield* (yield* PlanMembersRepo).list(planId)
    })

/** The plan's notes text (`PlanNotFound` for an unknown plan). */
export const getPlanNotesProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const planId = yield* decodeInput({ schema: IdInput, what: 'plan id' })(
            raw
        )
        return yield* (yield* PlanMembersRepo).notes(planId)
    })

/** Invites an editor by display name; owner only (`Unauthorized` without a session). */
export const invitePlanMemberProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const session = yield* sessions.require
        const input = yield* decodeInput({
            schema: InvitePlanMemberInputSchema,
            what: 'invite',
        })(raw)
        return yield* (yield* PlanMembersRepo).invite(
            session,
            input.plan_id,
            input.display_name
        )
    })
