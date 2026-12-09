import {
    base64url,
    createSessions,
    type Bindings,
    type D1Binding,
    type ResponseCookies,
    type SignedIn,
} from '@alecsibilia/ui-kit/server'
import { Clock, Context, Effect, Layer } from 'effect'

import { resources } from '../../resources.ts'
import type { Account, SignInReceipt } from '../../schemas/account.schema.ts'
import { appEnv } from '../bindings.ts'

/*
 * Demo accounts. The kit owns sessions (its `sessions` table, the cookie,
 * the lookup, sign-in and sign-out, the expiry cleanup); the demo owns its
 * `users` table (`migrations/0003-users.sql`) and hands the kit a user
 * lookup. Built once at module level like the other services.
 *
 * A demo user exists only for its one session (each sign-in creates a new
 * user), so a user goes when its session goes: on sign-out, and when the
 * kit's expired-session cleanup removes it (`onEnded`). Cleanup runs two
 * ways, both bounded: opportunistically on every `signIn` (the oldest
 * `SIGN_IN_CLEANUP_LIMIT` expired sessions), and from the Worker's hourly
 * cron (the kit's, from `sessions` in `src/resources.ts`).
 */

/** Expired sessions removed per `signIn` call. */
export const SIGN_IN_CLEANUP_LIMIT = 25

/** The demo's user, as the kit's session carries it. Times are epoch ms. */
export interface DemoUser {
    readonly display_name: string
    readonly created_at: number
}

/** A signed-in demo session. */
export type DemoSession = SignedIn<DemoUser>

/** A fresh demo user id. */
export function newUserId(): string {
    return `user_${base64url(crypto.getRandomValues(new Uint8Array(12)))}`
}

/** The demo user for a session's `user_id` (one indexed read). */
export async function lookupDemoUser({
    db,
    user_id,
}: {
    readonly db: D1Binding
    readonly user_id: string
}): Promise<DemoUser | undefined> {
    const row = await db
        .prepare(
            'SELECT display_name, created_at FROM users WHERE user_id = ?1'
        )
        .bind(user_id)
        .first<{ readonly display_name: string; readonly created_at: string }>()
    return row
        ? {
              display_name: row.display_name,
              created_at: Date.parse(row.created_at),
          }
        : undefined
}

/** Deletes the demo users left with no session. */
export async function deleteUsersWithoutSessions({
    db,
    user_ids,
}: {
    readonly db: D1Binding
    readonly user_ids: readonly string[]
}): Promise<void> {
    await db
        .prepare(
            'DELETE FROM users WHERE user_id IN (SELECT value FROM json_each(?1)) ' +
                'AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = users.user_id)'
        )
        .bind(JSON.stringify(user_ids))
        .run()
}

/** The demo's sessions over the kit's `sessions` table. */
export const sessions = createSessions<DemoUser>({
    resources,
    lookupUser: lookupDemoUser,
    onEnded: deleteUsersWithoutSessions,
})

interface AccountRepoShape {
    /**
     * Creates a demo user and a session for it, in one transaction, and sets
     * the session cookie. Clears a few expired sessions first.
     */
    readonly signIn: (
        display_name: string
    ) => Effect.Effect<SignInReceipt, never, Bindings | ResponseCookies>
    /** Renames the user; returns the account as the session now sees it. */
    readonly rename: (
        session: DemoSession,
        display_name: string
    ) => Effect.Effect<Account, never, Bindings>
}

const signIn = Effect.fn('AccountRepo.signIn')(function* (
    display_name: string
) {
    yield* sessions.purgeExpired(SIGN_IN_CLEANUP_LIMIT)
    const { DB } = yield* appEnv
    const user_id = newUserId()
    const now = yield* Clock.currentTimeMillis
    const insertUser = DB.prepare(
        'INSERT INTO users (user_id, display_name, created_at) VALUES (?1, ?2, ?3)'
    ).bind(user_id, display_name, new Date(now).toISOString())
    const { expires_at } = yield* sessions.signIn({
        user_id,
        before: [insertUser],
    })
    return { user_id, display_name, expires_at }
})

const rename = Effect.fn('AccountRepo.rename')(function* (
    session: DemoSession,
    display_name: string
) {
    const { DB } = yield* appEnv
    yield* Effect.promise(() =>
        DB.prepare('UPDATE users SET display_name = ?1 WHERE user_id = ?2')
            .bind(display_name, session.user_id)
            .run()
    )
    return accountOf({ ...session, user: { ...session.user, display_name } })
})

/** The account view of a signed-in session (no D1 read: the session already carries the user). */
export function accountOf(session: DemoSession): Account {
    return {
        user_id: session.user_id,
        display_name: session.user.display_name,
        created_at: session.user.created_at,
        session_expires_at: session.expires_at,
    }
}

export class AccountRepo extends Context.Service<
    AccountRepo,
    AccountRepoShape
>()('@luca/ui-kit-demo/server/AccountRepo') {
    static readonly layer = Layer.succeed(AccountRepo, { signIn, rename })
}
