import type { ResultValue } from '@alecsibilia/ui-kit/logic'
import { GET, PRIVATE_READ } from '@alecsibilia/ui-kit/server'

import type {
    InvitePlanMemberError,
    InvitePlanMemberInput,
    PlanMembers,
    PlanMembersLoadError,
    PlanNotes,
} from '../../schemas/plan-collab.schema.ts'
import { runApp, runRead } from '../layer.ts'
import {
    getPlanMembersProgram,
    getPlanNotesProgram,
    invitePlanMemberProgram,
} from '../programs/plan-collab.programs.ts'

/*
 * Plan collaboration server functions (notes text, membership; (the demo's live-room edit policy).
 * Public HTTP endpoints: each decodes its raw argument first. Nothing else
 * lives at module level (this module ends up in the client bundle as
 * references).
 */

/** The plan's notes as text (the room's persisted copy). */
export const loadPlanNotes = GET(
    async (
        planId: string
    ): Promise<ResultValue<PlanNotes, PlanMembersLoadError>> => {
        'use server'
        return runRead({
            policy: PRIVATE_READ,
            program: getPlanNotesProgram(planId),
        })
    }
)

/** The plan's owner and editors. */
export const loadPlanMembers = GET(
    async (
        planId: string
    ): Promise<ResultValue<PlanMembers, PlanMembersLoadError>> => {
        'use server'
        return runRead({
            policy: PRIVATE_READ,
            program: getPlanMembersProgram(planId),
        })
    }
)

/**
 * Invites a user (by display name) to edit the plan's notes. Owner only;
 * an unowned plan is claimed by the caller. Form fields: `planId`, `displayName`.
 */
export async function invitePlanMember(
    input: InvitePlanMemberInput
): Promise<ResultValue<PlanMembers, InvitePlanMemberError>> {
    'use server'
    return runApp(invitePlanMemberProgram(input))
}
