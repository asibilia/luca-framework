import { decodeInput, NoInput } from '@alecsibilia/ui-kit/server'
import { Clock, Effect } from 'effect'

import {
    SignInInputSchema,
    UpdateDisplayNameInputSchema,
} from '../../schemas/account.schema.ts'
import { checkSignInLimit } from '../services/account-sign-in-limit.services.ts'
import {
    AccountRepo,
    accountOf,
    sessions,
} from '../services/account.services.ts'

/**
 * Creates a demo user + session and sets the session cookie. Rate-limited
 * per client (`RateLimited`, checked after decoding and before any write).
 */
export const signInProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const input = yield* decodeInput({
            schema: SignInInputSchema,
            what: 'sign-in',
        })(raw)
        yield* checkSignInLimit
        return yield* (yield* AccountRepo).signIn(input.display_name)
    })

/** Ends this browser's session (if any) and clears the cookie. Always `Ok`. */
export const signOutProgram = (raw: unknown) =>
    Effect.gen(function* () {
        yield* decodeInput({ schema: NoInput, what: 'sign-out' })(raw)
        yield* sessions.signOut
        return { signed_out_at: yield* Clock.currentTimeMillis }
    })

/** Who is looking (never `Unauthorized`). Reads the session, so never shared-cached. */
export const getViewerProgram = (raw: unknown) =>
    Effect.gen(function* () {
        yield* decodeInput({ schema: NoInput, what: 'viewer' })(raw)
        const state = yield* sessions.current
        return state._tag === 'SignedIn'
            ? ({
                  _tag: 'SignedIn',
                  display_name: state.user.display_name,
              } as const)
            : ({ _tag: 'Anonymous' } as const)
    })

/** The signed-in user's account, or `Unauthorized`. */
export const getAccountProgram = (raw: unknown) =>
    Effect.gen(function* () {
        yield* decodeInput({ schema: NoInput, what: 'account' })(raw)
        return accountOf(yield* sessions.require)
    })

/** Renames the signed-in user, or `Unauthorized`. */
export const updateDisplayNameProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const session = yield* sessions.require
        const input = yield* decodeInput({
            schema: UpdateDisplayNameInputSchema,
            what: 'display name',
        })(raw)
        return yield* (yield* AccountRepo).rename(session, input.display_name)
    })
