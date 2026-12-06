import { Clock, Context, Effect, Layer } from 'effect'

import { Bindings } from './bindings.ts'
import { Unauthorized } from './errors.ts'
import { parseCookieHeader, serializeCookie } from './request.ts'
import { ResponseCookies } from './response-cookies.ts'

import type {
    D1Binding,
    D1Statement,
    ResourcesDecl,
} from '../logic/resources.ts'

/*
 * Sessions: an opaque session cookie backed by the kit's own D1 table
 * (`sessions`, `migrations/0001-sessions.sql`, applied by `uiKitApp` and the
 * local tooling next to the app's migrations). The kit owns only that
 * table: users are the app's, and the app hands the kit a user lookup.
 *
 * - The cookie holds a random 256-bit token (base64url). D1 stores only its
 *   SHA-256, so the table can't be replayed as cookies.
 * - `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (named `__Host-sid`).
 *   Only a plain-http request to localhost gets an insecure cookie, `sid`.
 * - Expiry is server-side (`sessions.expires_at`); the cookie's Max-Age
 *   mirrors it. Reads never write, so a session isn't extended on use.
 * - The Worker puts a lazy lookup on `locals.session`: D1 is read only when
 *   something needs the session (a program reading `Session`, or an
 *   `auth: "required"` page). Reading it marks the call as personal, so a
 *   shared cache never keeps the answer.
 */

/** How long a session lasts by default (server-side expiry; the cookie mirrors it). */
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60

/** A signed-in session: the kit's row plus the app's user. Times are epoch ms. */
export interface SignedIn<U> {
    readonly _tag: 'SignedIn'
    /** SHA-256 (hex) of the cookie token: the `sessions` row id. */
    readonly session_id: string
    readonly user_id: string
    readonly expires_at: number
    readonly user: U
}

/** A session as `locals.session` holds it once resolved: plain data. */
export type SessionState<U = unknown> =
    | { readonly _tag: 'SignedOut' }
    | SignedIn<U>

export const SIGNED_OUT: { readonly _tag: 'SignedOut' } = Object.freeze({
    _tag: 'SignedOut',
})

/** A lookup not run yet: `resolve` reads D1 on its first call and memoizes the answer. */
export interface LazySession {
    readonly _tag: 'Lazy'
    readonly resolve: () => Promise<SessionState>
}

/** What `locals.session` holds: a resolved session, or a lookup that runs when first needed. */
export type SessionSlot = SessionState | LazySession

/** Hosts that may get an insecure (`http:`) session cookie: local dev only. */
const LOCAL_HOSTS: ReadonlySet<string> = new Set([
    'localhost',
    '127.0.0.1',
    '[::1]',
])

/** The cookie name and `Secure` flag for a request URL. */
export function sessionCookieSpec(url: URL): {
    readonly name: string
    readonly secure: boolean
} {
    const insecure = url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)
    return insecure
        ? { name: 'sid', secure: false }
        : { name: '__Host-sid', secure: true }
}

/** A token is 32 random bytes as base64url: 43 characters. */
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/

/** Bytes as base64url (no padding). */
export function base64url(bytes: Uint8Array): string {
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
}

/** A fresh opaque session token (256 bits). */
export function newSessionToken(): string {
    return base64url(crypto.getRandomValues(new Uint8Array(32)))
}

/** The `sessions.session_id` for a token: SHA-256, hex. */
export async function sessionIdOf(token: string): Promise<string> {
    const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(token)
    )
    return [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
}

/** The session token in the request's cookie, if it has a well-formed one. */
export function sessionTokenOf(request: Request): string | undefined {
    const { name } = sessionCookieSpec(new URL(request.url))
    const token = parseCookieHeader(request.headers.get('cookie'))[name]
    return token !== undefined && TOKEN_SHAPE.test(token) ? token : undefined
}

/** `Set-Cookie` for a new session. */
export function sessionCookie({
    url,
    token,
    maxAge = SESSION_TTL_SECONDS,
}: {
    readonly url: URL
    readonly token: string
    readonly maxAge?: number
}): string {
    const { name, secure } = sessionCookieSpec(url)
    return serializeCookie(name, token, {
        path: '/',
        httpOnly: true,
        secure,
        sameSite: 'Lax',
        maxAge,
    })
}

/** `Set-Cookie` that removes the session cookie. */
export function clearSessionCookie(url: URL): string {
    const { name, secure } = sessionCookieSpec(url)
    return serializeCookie(name, '', {
        path: '/',
        httpOnly: true,
        secure,
        sameSite: 'Lax',
        maxAge: 0,
    })
}

/** A resolved session for a slot (runs the lookup if it is lazy). */
export async function resolveSlot(slot: SessionSlot): Promise<SessionState> {
    return slot._tag === 'Lazy' ? slot.resolve() : slot
}

/** `locals.session` as a slot (`SignedOut` when absent or malformed). */
export function sessionSlotFromLocals(
    locals: Readonly<Record<string, unknown>>
): SessionSlot {
    const value: unknown = locals.session
    if (typeof value !== 'object' || value === null) return SIGNED_OUT
    const tag: unknown = Reflect.get(value, '_tag')
    if (tag === 'SignedIn' || tag === 'Lazy') {
        // Put there by the Worker's prelude (`createSessions().lazy`) or a test.
        return value as SessionSlot
    }
    return SIGNED_OUT
}

interface SessionShape {
    /** This request's session (runs the lazy lookup on first use). Reading it marks the call as personal. */
    readonly current: Effect.Effect<SessionState>
}

/**
 * This request's session as an Effect service, provided per call from
 * `locals.session` (like `Bindings`). `onRead` runs when a program reads
 * it: `runRead` uses that to force `Cache-Control: private, no-store`.
 * Apps read it through their `createSessions` helpers, which type the user.
 */
export class Session extends Context.Service<Session, SessionShape>()(
    '@alecsibilia/ui-kit/server/Session'
) {
    /** The service value for one call. */
    static forCall(
        slot: SessionSlot,
        onRead: () => void = () => {}
    ): SessionShape {
        return {
            current: Effect.suspend(() => {
                onRead()
                return Effect.promise(() => resolveSlot(slot))
            }),
        }
    }

    static layer(slot: SessionSlot, onRead?: () => void): Layer.Layer<Session> {
        return Layer.succeed(Session, Session.forCall(slot, onRead))
    }
}

/** What an app hands the kit: how to find a session's user, and what to do when sessions end. */
export interface SessionsConfig<U> {
    readonly resources: ResourcesDecl
    /** The user for a session's `user_id`, or `undefined` (the session then counts as signed out). */
    readonly lookupUser: (args: {
        readonly db: D1Binding
        readonly user_id: string
    }) => Promise<U | undefined>
    /** Runs after sessions end (sign-out, expiry cleanup) with their users' ids. */
    readonly onEnded?: (args: {
        readonly db: D1Binding
        readonly user_ids: readonly string[]
    }) => Promise<void>
    readonly ttlSeconds?: number
}

interface SessionRow {
    readonly session_id: string
    readonly user_id: string
    readonly expires_at: string
}

/** The app's sessions: typed reads, sign-in and sign-out, and the expiry cleanup. */
export interface Sessions<U> {
    readonly config: SessionsConfig<U>
    /** The D1 binding name that holds the `sessions` table. */
    readonly database: string
    /** The session for a request, run once (one or two indexed D1 reads; none without a cookie). */
    readonly resolve: (
        request: Request,
        db: D1Binding,
        nowMs: number
    ) => Promise<SessionState<U>>
    /** The request's session as a lazy lookup (`locals.session`). `db` is called only when it runs. */
    readonly lazy: (
        request: Request,
        db: () => D1Binding,
        nowMs: number
    ) => SessionSlot
    /** This call's session, typed. Reading it marks the call as personal. */
    readonly current: Effect.Effect<SessionState<U>, never, Session>
    /** The signed-in session, or a typed `Unauthorized`. */
    readonly require: Effect.Effect<SignedIn<U>, Unauthorized, Session>
    /**
     * Starts a session for `user_id`: inserts the row (after `before`, in one
     * D1 transaction, so an app creates its user and the session together)
     * and sets the cookie. Returns when the session ends (epoch ms).
     */
    readonly signIn: (args: {
        readonly user_id: string
        readonly before?: readonly D1Statement[]
    }) => Effect.Effect<
        { readonly expires_at: number },
        never,
        Bindings | ResponseCookies
    >
    /** Ends this call's session (if any) and clears the cookie. */
    readonly signOut: Effect.Effect<
        void,
        never,
        Bindings | ResponseCookies | Session
    >
    /** Deletes up to `limit` expired sessions (oldest first); returns how many. */
    readonly purgeExpired: (
        limit: number
    ) => Effect.Effect<number, never, Bindings>
}

/**
 * The app's sessions over the kit's `sessions` table.
 *
 * @example
 * ```ts
 * export const sessions = createSessions<DemoUser>({
 *     resources,
 *     lookupUser: ({ db, user_id }) => findUser(db, user_id),
 * })
 * const session = yield* sessions.require
 * ```
 */
export function createSessions<U>(config: SessionsConfig<U>): Sessions<U> {
    const database = config.resources.sessions?.database
    if (database === undefined) {
        throw new Error(
            'createSessions: the resource declaration has no `sessions: { database }`'
        )
    }
    const ttl = config.ttlSeconds ?? SESSION_TTL_SECONDS
    const dbOf = (env: Readonly<Record<string, unknown>>): D1Binding =>
        // `Bindings` holds the checked lazy env: reading it validates the binding.
        env[database] as D1Binding

    const resolve = async (
        request: Request,
        db: D1Binding,
        nowMs: number
    ): Promise<SessionState<U>> => {
        const token = sessionTokenOf(request)
        if (token === undefined) return SIGNED_OUT
        const row = await db
            .prepare(
                'SELECT session_id, user_id, expires_at FROM sessions ' +
                    'WHERE session_id = ?1 AND expires_at > ?2'
            )
            .bind(await sessionIdOf(token), new Date(nowMs).toISOString())
            .first<SessionRow>()
        if (!row) return SIGNED_OUT
        const user = await config.lookupUser({ db, user_id: row.user_id })
        if (user === undefined) return SIGNED_OUT
        return {
            _tag: 'SignedIn',
            session_id: row.session_id,
            user_id: row.user_id,
            expires_at: Date.parse(row.expires_at),
            user,
        }
    }

    const current = Effect.gen(function* () {
        const state = yield* (yield* Session).current
        // The slot was made by `lazy` above, so its user is a `U`.
        return state as SessionState<U>
    })

    const onEnded = config.onEnded
    const ended = (db: D1Binding, user_ids: readonly string[]) =>
        onEnded === undefined || user_ids.length === 0
            ? Effect.void
            : Effect.promise(() => onEnded({ db, user_ids }))

    return {
        config,
        database,
        resolve,
        lazy: (request, db, nowMs) => {
            if (sessionTokenOf(request) === undefined) return SIGNED_OUT
            let pending: Promise<SessionState> | undefined
            return {
                _tag: 'Lazy',
                resolve: () => {
                    pending ??= resolve(request, db(), nowMs)
                    return pending
                },
            }
        },
        current,
        require: Effect.gen(function* () {
            const state = yield* current
            if (state._tag === 'SignedOut') {
                return yield* new Unauthorized({
                    message: 'Sign in to continue.',
                })
            }
            return state
        }),
        signIn: ({ user_id, before = [] }) =>
            Effect.gen(function* () {
                const db = dbOf(yield* Bindings)
                const now = yield* Clock.currentTimeMillis
                const expires_at = now + ttl * 1000
                const token = newSessionToken()
                const session_id = yield* Effect.promise(() =>
                    sessionIdOf(token)
                )
                const insert = db
                    .prepare(
                        'INSERT INTO sessions (session_id, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)'
                    )
                    .bind(
                        session_id,
                        user_id,
                        new Date(now).toISOString(),
                        new Date(expires_at).toISOString()
                    )
                yield* Effect.promise(() => db.batch([...before, insert]))
                const cookies = yield* ResponseCookies
                yield* cookies.set(
                    sessionCookie({
                        url: cookies.requestUrl,
                        token,
                        maxAge: ttl,
                    })
                )
                return { expires_at }
            }),
        signOut: Effect.gen(function* () {
            const state = yield* (yield* Session).current
            if (state._tag === 'SignedIn') {
                const db = dbOf(yield* Bindings)
                yield* Effect.promise(() =>
                    db
                        .prepare('DELETE FROM sessions WHERE session_id = ?1')
                        .bind(state.session_id)
                        .run()
                )
                yield* ended(db, [state.user_id])
            }
            const cookies = yield* ResponseCookies
            yield* cookies.set(clearSessionCookie(cookies.requestUrl))
        }),
        purgeExpired: (limit) =>
            Effect.gen(function* () {
                const db = dbOf(yield* Bindings)
                const nowIso = new Date(
                    yield* Clock.currentTimeMillis
                ).toISOString()
                const removed = yield* Effect.promise(() =>
                    db
                        .prepare(
                            'DELETE FROM sessions WHERE session_id IN ' +
                                '(SELECT session_id FROM sessions WHERE expires_at <= ?1 ORDER BY expires_at LIMIT ?2) ' +
                                'RETURNING user_id'
                        )
                        .bind(nowIso, limit)
                        .all<{ readonly user_id: string }>()
                )
                const user_ids = removed.results.map((row) => row.user_id)
                yield* ended(db, user_ids)
                return user_ids.length
            }),
    }
}
