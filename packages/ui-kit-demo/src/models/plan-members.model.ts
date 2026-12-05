import {
    formIdle,
    formStatusOf,
    formSubmitting,
    matchTag,
    type FormFields,
    type FormStatus,
    type ResultValue,
    type UnexpectedQueryError,
} from '@alecsibilia/ui-kit/logic'

import type {
    InvitePlanMemberError,
    InvitePlanMemberInput,
    PlanMembers,
    PlanRole,
} from '../schemas/plan-collab.schema.ts'

/**
 * Who may edit a plan's notes (the demo's example policy for the plan
 * room's `authorize(user, room, "edit")`: the owner and invited members),
 * and the owner's invite form (`<Form>` over `planCollab/invite`; works
 * without JS). A successful invite refetches the members (`invalidates`);
 * the invitee's open editor turns editable when its room socket reconnects
 * as an Editor (next page load, or a viewer change).
 */
export interface PlanMembersModel {
    readonly planId: string
    readonly invite: FormStatus
}

export type PlanMembersMsg =
    | { readonly _tag: 'InviteSubmitted'; readonly fields: FormFields }
    | {
          readonly _tag: 'InviteFinished'
          readonly result: ResultValue<
              PlanMembers,
              InvitePlanMemberError | UnexpectedQueryError
          >
      }

export type PlanMembersCommand = {
    readonly _tag: 'SubmitInvite'
    readonly input: InvitePlanMemberInput
}

export function initPlanMembers(planId: string): PlanMembersModel {
    return { planId, invite: formIdle }
}

/** The `invitePlanMember` input from the form (the server decodes and validates it). */
export function inviteInputOf(
    planId: string,
    fields: FormFields
): InvitePlanMemberInput {
    return { plan_id: planId, display_name: fields.display_name ?? '' }
}

export function updatePlanMembers(
    model: PlanMembersModel,
    msg: PlanMembersMsg
): readonly [PlanMembersModel, readonly PlanMembersCommand[]] {
    return matchTag(msg, {
        InviteSubmitted: ({ fields }) =>
            model.invite._tag === 'Submitting'
                ? [model, []]
                : [
                      { ...model, invite: formSubmitting },
                      [
                          {
                              _tag: 'SubmitInvite',
                              input: inviteInputOf(model.planId, fields),
                          },
                      ],
                  ],
        InviteFinished: ({ result }) => [
            { ...model, invite: formStatusOf(result) },
            [],
        ],
    })
}

// Selectors ------------------------------------------------------------------

export interface MemberRow {
    readonly id: string
    readonly name: string
    readonly role: PlanRole
}

export function memberRows(members: PlanMembers): readonly MemberRow[] {
    return members.members.map((member) => ({
        id: member.display_name,
        name: member.display_name,
        role: member.role,
    }))
}

export function membersSummary(members: PlanMembers): string {
    const n = members.members.length
    if (n === 0)
        return 'No owner yet: the first signed-in user to invite someone becomes the owner.'
    return n === 1
        ? '1 person may edit the notes.'
        : `${n} people may edit the notes.`
}

export function roleTone(row: MemberRow): 'violet' | 'info' {
    return row.role === 'Owner' ? 'violet' : 'info'
}
