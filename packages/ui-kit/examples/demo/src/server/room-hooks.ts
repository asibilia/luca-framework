import type { LiveRoomsHooks, LiveUser } from '@alecsibilia/ui-kit/live/server'
import { bindingsOf, type D1Binding } from '@alecsibilia/ui-kit/server'

import { sessions } from './services/account.services.ts'

import { LIVE_ROOMS, PAGE_ROOM_KEYS } from '../live-rooms.ts'
import { resources } from '../resources.ts'

/*
 * The app's live room hooks (example policies; the kit has none). Plain
 * async functions over the D1 binding, no Effect: they run in the Worker
 * before an upgrade and in the room Durable Object, outside any server
 * function call. Each is at most one indexed D1 read (persist: one write).
 *
 * Sign-out: the room re-checks `authorize(user, room, "edit")` on a
 * writing socket at most every `recheckEditMs` (30 s). The edit check joins
 * `sessions`, so a signed-out (or expired, or un-invited) session fails it
 * and the room closes all of that session's sockets in the room (4403); the
 * client reconnects as who it now is. Closing sockets at sign-out instead
 * would need a user → rooms index (a write on every connect, or another
 * Durable Object): a cost on the cheap presence path, to protect what is
 * only a display name. Presence sockets end when the page they belong to
 * goes away (the kit client reconnects its rooms when the viewer changes).
 */

/** The Worker env, typed and checked when read (hooks run outside a server function). */
const lazyAppEnv = bindingsOf(resources).lazy

/** The plan notes' largest stored Yjs state (a few pages of text plus history). */
export const PLAN_NOTES_MAX_BYTES = 64 * 1024
/** Debounce of the notes' D1 copy. */
export const PLAN_NOTES_PERSIST_MS = 2_000

const PAGE_KEYS: ReadonlySet<string> = new Set(PAGE_ROOM_KEYS)

/** The connecting user from the session cookie (no cookie: no D1 read). */
export async function liveUserOf(
    request: Request,
    db: D1Binding,
    nowMs: number
): Promise<LiveUser> {
    const session = await sessions.resolve(request, db, nowMs)
    return session._tag === 'SignedIn'
        ? {
              _tag: 'Member',
              userId: session.user_id,
              name: session.user.display_name,
              session: session.session_id,
          }
        : { _tag: 'Guest' }
}

/** Whether the plan exists (join). */
export async function planExists(
    db: D1Binding,
    planId: string
): Promise<boolean> {
    return (
        (await db
            .prepare('SELECT 1 AS found FROM plans WHERE plan_id = ?1')
            .bind(planId)
            .first()) !== null
    )
}

/**
 * Whether this session may edit the plan: its user is the owner or an
 * invited member, and the session is still live (one indexed join).
 */
export async function mayEditPlan(
    db: D1Binding,
    user: LiveUser,
    planId: string,
    nowMs: number
): Promise<boolean> {
    if (user._tag !== 'Member') return false
    const row = await db
        .prepare(
            'SELECT 1 AS ok FROM plan_members m JOIN sessions s ON s.user_id = m.user_id ' +
                'WHERE m.plan_id = ?1 AND m.user_id = ?2 AND s.session_id = ?3 AND s.expires_at > ?4'
        )
        .bind(planId, user.userId, user.session, new Date(nowMs).toISOString())
        .first()
    return row !== null
}

/** The demo's hooks. `env` is the Worker env (the room object gets the same bindings). */
export const liveRoomHooks: LiveRoomsHooks<typeof LIVE_ROOMS, unknown> = {
    resolveUser: (request, env) =>
        liveUserOf(request, lazyAppEnv(env).DB, Date.now()),
    types: {
        page: {
            key: (key) => PAGE_KEYS.has(key),
            authorize: (_user, _room, action) => action === 'join',
        },
        plan: {
            authorize: (user, room, action, { env, now }) => {
                const db = lazyAppEnv(env).DB
                return action === 'join'
                    ? planExists(db, room.key)
                    : mayEditPlan(db, user, room.key, now)
            },
            docs: {
                notes: {
                    maxBytes: PLAN_NOTES_MAX_BYTES,
                    seed: async (room, { env }) => {
                        const row = await lazyAppEnv(env)
                            .DB.prepare(
                                'SELECT notes FROM plans WHERE plan_id = ?1'
                            )
                            .bind(room.key)
                            .first<{ notes: string }>()
                        return row?.notes || undefined
                    },
                    persist: {
                        debounceMs: PLAN_NOTES_PERSIST_MS,
                        run: async (snapshot, { env }) => {
                            await lazyAppEnv(env)
                                .DB.prepare(
                                    'UPDATE plans SET notes = ?1 WHERE plan_id = ?2'
                                )
                                .bind(snapshot.text, snapshot.room.key)
                                .run()
                        },
                    },
                },
            },
        },
    },
}
