import type {
    PlainTaggedError,
    Unauthorized,
    ValidationFailed,
} from '@alecsibilia/ui-kit/server'
import { Schema } from 'effect'

import { DisplayNameSchema } from './account.schema.ts'
import { PlanNotFound } from './planner.schema.ts'

/*
 * Wire shapes of plan collaboration: the notes' text copy, and membership: who may edit a plan's collaborative notes
 * (the demo's `authorize(user, room, "edit")` policy for `plan` rooms;
 * `migrations/0005-plan-members.sql`). Demo-grade: invite by display name
 * (the newest user with that name); a plan with no owner yet is claimed by
 * the first signed-in user who invites someone.
 *
 * The browser imports this file type-only.
 */

const PlanIdSchema = Schema.String.check(Schema.isBetweenLength(1, 64))

/** `invitePlanMember` input. Form fields: `plan_id`, `display_name`. */
export const InvitePlanMemberInputSchema = Schema.Struct({
    plan_id: PlanIdSchema,
    display_name: DisplayNameSchema,
})

/** A plan member's role. */
export const PlanRoleSchema = Schema.Literals(['Owner', 'Editor'])

/** The plan's members (`loadPlanMembers`, and what `invitePlanMember` returns). */
export const PlanMembersSchema = Schema.Struct({
    plan_id: Schema.String,
    members: Schema.Array(
        Schema.Struct({
            display_name: Schema.String,
            role: PlanRoleSchema,
            /** Epoch ms. */
            added_at: Schema.Number,
        })
    ),
})

/**
 * The plan's collaborative notes as plain text (`loadPlanNotes`): the copy
 * the plan room's `persist` hook writes to D1, for SSR, no-JS readers and
 * agents, and the notes island's fallback. Live edits come over the room's
 * `notes` doc socket; a `saved` room frame says when to refetch this.
 */
export const PlanNotesSchema = Schema.Struct({
    plan_id: Schema.String,
    text: Schema.String,
})

/** The caller isn't the plan's owner (only the owner invites). */
export class NotPlanOwner extends Schema.TaggedError<NotPlanOwner>()(
    'NotPlanOwner',
    {
        plan_id: Schema.String,
        message: Schema.String,
    }
) {}

/** No user has that display name. */
export class InviteeNotFound extends Schema.TaggedError<InviteeNotFound>()(
    'InviteeNotFound',
    {
        display_name: Schema.String,
        message: Schema.String,
    }
) {}

export type InvitePlanMemberInput = typeof InvitePlanMemberInputSchema.Type
export type PlanMembers = typeof PlanMembersSchema.Type
export type PlanNotes = typeof PlanNotesSchema.Type
export type PlanRole = typeof PlanRoleSchema.Type

export type InvitePlanMemberError = PlainTaggedError<
    | Unauthorized
    | ValidationFailed
    | PlanNotFound
    | NotPlanOwner
    | InviteeNotFound
>
export type PlanMembersLoadError = PlainTaggedError<
    ValidationFailed | PlanNotFound
>
