import type { Bindings } from '@alecsibilia/ui-kit/server'
import { Clock, Context, Effect, Layer } from 'effect'

import type { DemoSession } from './account.services.ts'

import {
    InviteeNotFound,
    NotPlanOwner,
    type PlanMembers,
    type PlanNotes,
} from '../../schemas/plan-collab.schema.ts'
import { PlanNotFound } from '../../schemas/planner.schema.ts'
import { appEnv } from '../bindings.ts'

/*
 * PlanMembersRepo: `plan_members` in D1, and the notes' text copy (`plans.notes`). Read by the live rooms' `plan`
 * policy (`live-rooms.ts`, outside Effect) and written only here.
 */

const d1 = <A>(run: () => Promise<A>): Effect.Effect<A> => Effect.promise(run)

interface MemberRow {
    readonly display_name: string
    readonly role: 'owner' | 'editor'
    readonly added_at: string
}

type SignedIn = DemoSession

interface PlanMembersRepoShape {
    readonly notes: (
        planId: string
    ) => Effect.Effect<PlanNotes, PlanNotFound, Bindings>
    readonly list: (
        planId: string
    ) => Effect.Effect<PlanMembers, PlanNotFound, Bindings>
    readonly invite: (
        session: SignedIn,
        planId: string,
        displayName: string
    ) => Effect.Effect<
        PlanMembers,
        PlanNotFound | NotPlanOwner | InviteeNotFound,
        Bindings
    >
}

const requirePlan = (planId: string) =>
    Effect.gen(function* () {
        const { DB } = yield* appEnv
        const found = yield* d1(() =>
            DB.prepare('SELECT 1 AS found FROM plans WHERE plan_id = ?1')
                .bind(planId)
                .first()
        )
        if (!found) {
            return yield* new PlanNotFound({
                plan_id: planId,
                message: `Loadout plan "${planId}" does not exist.`,
            })
        }
    })

const listMembers = Effect.fn('PlanMembersRepo.list')(function* (
    planId: string
) {
    yield* requirePlan(planId)
    const { DB } = yield* appEnv
    const { results } = yield* d1(() =>
        DB.prepare(
            'SELECT u.display_name, m.role, m.added_at FROM plan_members m JOIN users u ON u.user_id = m.user_id ' +
                "WHERE m.plan_id = ?1 ORDER BY m.role = 'owner' DESC, m.added_at"
        )
            .bind(planId)
            .all<MemberRow>()
    )
    return {
        plan_id: planId,
        members: results.map((row) => ({
            display_name: row.display_name,
            role:
                row.role === 'owner' ? ('Owner' as const) : ('Editor' as const),
            added_at: Date.parse(row.added_at),
        })),
    }
})

const loadNotes = Effect.fn('PlanMembersRepo.notes')(function* (
    planId: string
) {
    const { DB } = yield* appEnv
    const row = yield* d1(() =>
        DB.prepare('SELECT notes FROM plans WHERE plan_id = ?1')
            .bind(planId)
            .first<{ notes: string }>()
    )
    if (!row) {
        return yield* new PlanNotFound({
            plan_id: planId,
            message: `Loadout plan "${planId}" does not exist.`,
        })
    }
    return { plan_id: planId, text: row.notes }
})

/**
 * Adds an editor. The caller must own the plan; a plan with no owner is
 * claimed by the caller first (demo-grade). The invitee is the newest user
 * with that display name. Inviting an existing member (or the owner) is a
 * no-op.
 */
const invite = Effect.fn('PlanMembersRepo.invite')(function* (
    session: SignedIn,
    planId: string,
    displayName: string
) {
    yield* requirePlan(planId)
    const { DB } = yield* appEnv
    const nowIso = new Date(yield* Clock.currentTimeMillis).toISOString()
    // Claim an unowned plan (the one-owner index makes a race harmless).
    yield* d1(() =>
        DB.prepare(
            'INSERT INTO plan_members (plan_id, user_id, role, added_at) ' +
                "SELECT ?1, ?2, 'owner', ?3 WHERE NOT EXISTS " +
                "(SELECT 1 FROM plan_members WHERE plan_id = ?1 AND role = 'owner') " +
                'ON CONFLICT DO NOTHING'
        )
            .bind(planId, session.user_id, nowIso)
            .run()
    )
    const owner = yield* d1(() =>
        DB.prepare(
            "SELECT user_id FROM plan_members WHERE plan_id = ?1 AND role = 'owner'"
        )
            .bind(planId)
            .first<{ user_id: string }>()
    )
    if (owner?.user_id !== session.user_id) {
        return yield* new NotPlanOwner({
            plan_id: planId,
            message: "Only the plan's owner can invite editors.",
        })
    }
    const invitee = yield* d1(() =>
        DB.prepare(
            'SELECT user_id FROM users WHERE display_name = ?1 ORDER BY created_at DESC LIMIT 1'
        )
            .bind(displayName)
            .first<{ user_id: string }>()
    )
    if (!invitee) {
        return yield* new InviteeNotFound({
            display_name: displayName,
            message: `Nobody is called "${displayName}".`,
        })
    }
    yield* d1(() =>
        DB.prepare(
            "INSERT INTO plan_members (plan_id, user_id, role, added_at) VALUES (?1, ?2, 'editor', ?3) " +
                'ON CONFLICT (plan_id, user_id) DO NOTHING'
        )
            .bind(planId, invitee.user_id, nowIso)
            .run()
    )
    return yield* listMembers(planId)
})

export class PlanMembersRepo extends Context.Service<
    PlanMembersRepo,
    PlanMembersRepoShape
>()('@luca/ui-kit-demo/server/PlanMembersRepo') {
    static readonly layer = Layer.succeed(PlanMembersRepo, {
        notes: loadNotes,
        list: listMembers,
        invite,
    })
}
