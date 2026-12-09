import { GUEST } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import { signInProgram } from './programs/account.programs.ts'
import {
    getPlanNotesProgram,
    invitePlanMemberProgram,
} from './programs/plan-collab.programs.ts'
import { liveRoomHooks, liveUserOf, mayEditPlan } from './room-hooks.ts'

import {
    callProgram,
    fakeAppEnv,
    fakeDemoD1,
    sessionFrom,
    withCookie,
    type FakeDemoD1,
} from '../../tests/support/fake-app-env.ts'
import { planRoom } from '../live-rooms.ts'

/** Signs in as `name`: the session, and a room upgrade request carrying its cookie. */
async function signedIn(db: FakeDemoD1, name: string) {
    const env = fakeAppEnv({ DB: db })
    const signed = await callProgram(signInProgram({ display_name: name }), {
        env,
    })
    const cookie = signed.record.cookies[0]!
    return {
        env,
        session: await sessionFrom(db, cookie),
        request: withCookie('http://127.0.0.1:5400/live/room/plan/x', cookie),
    }
}

describe("live rooms: the demo's plan policy", () => {
    it('owner + invited members edit; others read; sign-out ends edit access', async () => {
        const db = fakeDemoD1()
        const owner = await signedIn(db, 'Olive')
        const friend = await signedIn(db, 'Fern')
        const stranger = await signedIn(db, 'Stan')
        const now = Date.now()
        const userOf = (s: { request: Request }) =>
            liveUserOf(s.request, db, now)
        const invite = (display_name: string, session?: unknown) =>
            callProgram(
                invitePlanMemberProgram({
                    plan_id: 'voltar-main',
                    display_name,
                }),
                { env: owner.env, session }
            ).then((c) => c.result)

        expect(
            await mayEditPlan(db, await userOf(owner), 'voltar-main', now)
        ).toBe(false)
        // The seeded plan has no owner: the first inviter claims it.
        expect(await invite('Fern', owner.session)).toMatchObject({
            _tag: 'Ok',
            value: {
                members: [
                    { display_name: 'Olive', role: 'Owner' },
                    { display_name: 'Fern', role: 'Editor' },
                ],
            },
        })
        expect(
            await mayEditPlan(db, await userOf(owner), 'voltar-main', now)
        ).toBe(true)
        expect(
            await mayEditPlan(db, await userOf(friend), 'voltar-main', now)
        ).toBe(true)
        expect(
            await mayEditPlan(db, await userOf(stranger), 'voltar-main', now)
        ).toBe(false)
        expect(await mayEditPlan(db, GUEST, 'voltar-main', now)).toBe(false)

        // Only the owner invites; unknown names are typed errors.
        expect(await invite('Stan', stranger.session)).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'NotPlanOwner' },
        })
        expect(await invite('Zed', owner.session)).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'InviteeNotFound' },
        })
        expect(await invite('Fern')).toMatchObject({
            _tag: 'Err',
            error: { _tag: 'Unauthorized' },
        })

        // Sign-out deletes the session: the room's re-check fails.
        const fernUser = await userOf(friend)
        db.db
            .query(
                "DELETE FROM sessions WHERE user_id = (SELECT user_id FROM users WHERE display_name = 'Fern')"
            )
            .run()
        expect(await mayEditPlan(db, fernUser, 'voltar-main', now)).toBe(false)
    })

    it('hooks: page keys are the presence routes; plan join needs the plan; notes seed and persist through D1', async () => {
        const db = fakeDemoD1()
        const env = fakeAppEnv({ DB: db })
        const ctx = { env, now: Date.now() }
        const { page, plan } = liveRoomHooks.types
        expect(page.key?.('LiveDemo')).toBe(true)
        expect(page.key?.('nope')).toBe(false)
        expect(
            await plan.authorize(GUEST, planRoom('voltar-main'), 'join', ctx)
        ).toBe(true)
        expect(
            await plan.authorize(GUEST, planRoom('missing'), 'join', ctx)
        ).toBe(false)

        const notes = plan.docs!.notes!
        expect(await notes.seed!(planRoom('voltar-main'), ctx)).toBeUndefined()
        await notes.persist!.run(
            {
                room: planRoom('voltar-main'),
                doc: 'notes',
                text: 'hello notes',
                state: new Uint8Array(),
            },
            ctx
        )
        expect(await notes.seed!(planRoom('voltar-main'), ctx)).toBe(
            'hello notes'
        )
        const read = await callProgram(getPlanNotesProgram('voltar-main'), {
            env,
        })
        expect(read.result).toEqual({
            _tag: 'Ok',
            value: { plan_id: 'voltar-main', text: 'hello notes' },
        })
    })
})
