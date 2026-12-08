import { Schema, type Effect } from 'effect'

import type { CallServices } from './run.ts'
import type { SessionState } from './session.ts'

/*
 * The route guard (`defineServerApp({ guard })`): an Effect the Worker runs
 * before a page render, with the request, the matched route and the
 * session. It answers render (200 or 410), not found, a redirect or
 * sign-in. The app owns the decision; the kit turns the answer into the
 * response.
 */

/** The route a guarded request matched: a page from the table, or none. */
export type GuardRoute =
    | {
          readonly _tag: 'Page'
          /** The route's tag in the route table. */
          readonly tag: string
          /** The decoded path params. */
          readonly params: Readonly<Record<string, string>>
      }
    | { readonly _tag: 'NoRoute' }

/** What a guard sees of a page request. */
export interface GuardInput {
    /** The request URL (`url.host` is the request host). */
    readonly url: URL
    /** The request method. */
    readonly method: string
    readonly route: GuardRoute
    /**
     * The request's session, resolved lazily: D1 is read only if the guard
     * runs it, at most once per request (shared with `locals.session`).
     */
    readonly session: Effect.Effect<SessionState>
}

const GuardRenderStatusSchema = Schema.Literals([200, 410])

const GuardRedirectStatusSchema = Schema.Literals([301, 302, 303, 307, 308])

/** A status a guard's `Render` answer may carry. */
export type GuardRenderStatus = typeof GuardRenderStatusSchema.Type

/** A redirect status a guard may answer. */
export type GuardRedirectStatus = typeof GuardRedirectStatusSchema.Type

/**
 * A guard's answer as a schema, the one source of `GuardAnswer`: the
 * Worker checks what a guard returns with it (anything else is a defect).
 */
export const GuardAnswerSchema = Schema.Union([
    Schema.TaggedStruct('Render', { status: GuardRenderStatusSchema }),
    Schema.TaggedStruct('NotFound', {}),
    Schema.TaggedStruct('Redirect', {
        to: Schema.String,
        status: GuardRedirectStatusSchema,
    }),
    Schema.TaggedStruct('SignIn', {}),
])

/** A guard's answer (build one with `Guard`). */
export type GuardAnswer = typeof GuardAnswerSchema.Type

/**
 * The app's route guard: decides a page request before render. It never
 * fails and never writes (speculative prefetch and plain GETs run it, and
 * reads never write): a write before a redirect is a mutation behind a
 * `Form` on the page it redirects to.
 *
 * @example
 * ```ts
 * const guard: ServerGuard<AppServices> = ({ route, session }) =>
 *     Effect.gen(function* () {
 *         if (route._tag === 'Page' && route.tag === 'Admin') {
 *             const state = yield* session
 *             if (state._tag === 'SignedOut') return Guard.notFound()
 *         }
 *         return Guard.render()
 *     })
 * ```
 */
export type ServerGuard<R> = (
    input: GuardInput
) => Effect.Effect<GuardAnswer, never, R | CallServices>

const PLACEHOLDER_ORIGIN = 'https://guard.invalid'

/**
 * A path with exactly one leading `/` that stays on the request's host.
 * `//` and `/\` are other hosts to a browser, and the URL parser drops tabs
 * and newlines first (so `/\t/evil` is `//evil`): the path must resolve
 * against a placeholder origin without leaving it.
 */
function isLocalPath(to: string): boolean {
    if (!to.startsWith('/') || to[1] === '/' || to[1] === '\\') return false
    try {
        return new URL(to, PLACEHOLDER_ORIGIN).origin === PLACEHOLDER_ORIGIN
    } catch {
        return false
    }
}

function isHttpsUrl(to: string): boolean {
    if (!to.startsWith('https://')) return false
    try {
        return new URL(to).host !== ''
    } catch {
        return false
    }
}

/**
 * The guard's answers. A guard never writes: it decides only.
 *
 * @example
 * ```ts
 * Guard.render() // let it through
 * Guard.render({ status: 410 }) // the page, saying the link no longer works
 * Guard.notFound() // the NotFound page, 404
 * Guard.redirect({ to: '/trainers/abc', status: 301 })
 * Guard.signIn() // 303 to sign-in with ?next=
 * ```
 */
export const Guard = {
    /** Render the matched page with `status` (default 200). With no route, the NotFound page. */
    render: ({
        status = 200,
    }: { readonly status?: GuardRenderStatus } = {}): GuardAnswer => ({
        _tag: 'Render',
        status,
    }),
    /** The NotFound page with 404, never the matched page. */
    notFound: (): GuardAnswer => ({ _tag: 'NotFound' }),
    /**
     * Redirect to a path starting with one `/` (resolved against the request
     * URL) or an `https://` URL. Anything else throws (no open redirect).
     */
    redirect: ({
        to,
        status,
    }: {
        readonly to: string
        readonly status: GuardRedirectStatus
    }): GuardAnswer => {
        if (!isLocalPath(to) && !isHttpsUrl(to)) {
            throw new Error(
                `guard: redirect target "${to}" must be a path starting with one "/" or an https:// URL.`
            )
        }
        return { _tag: 'Redirect', to, status }
    },
    /** The same 303 to sign-in with `?next=` that `auth: "required"` gives. */
    signIn: (): GuardAnswer => ({ _tag: 'SignIn' }),
} as const
