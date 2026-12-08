import type { PathKind } from './page-routes.ts'
import { BASE_HEADERS, withStatus } from './security.ts'

import type { D1Binding } from '../logic/resources.ts'
import {
    clearFormFlash,
    readFormFlash,
    type FormFlash,
} from '../server/form-actions.ts'
import {
    resolveSlot,
    SIGNED_OUT,
    type Sessions,
    type SessionSlot,
} from '../server/session.ts'

/**
 * What the Worker (and the dev middleware) does for a request before Solid
 * sees it, and to the page response after:
 *
 * - puts the session on `locals.session` as a lazy lookup: no cookie,
 *   `SignedOut` and no D1; with a cookie, D1 is read only when a program
 *   reads the `Session` service;
 * - for `auth: "required"` routes: resolves it now, and with no session
 *   redirects to the sign-in page with `?next=`, before any render;
 * - for page renders: reads Solid's no-JS flash cookie (a form post's
 *   outcome) onto `locals.formFlash` and clears it on the response;
 * - sets the page's `Cache-Control`: SSR HTML carries a per-request CSP
 *   nonce and may carry a session or a flash, so it is never shared-cached.
 *   With Workers Cache on, a response without `Cache-Control` would be
 *   cached by the edge's heuristics, so every page says so explicitly.
 *
 * One function for both surfaces, so dev and workerd agree.
 */

/** `Cache-Control` of SSR pages (never shared: nonce, session, flash). */
export const PAGE_CACHE_CONTROL = {
    /** A session cookie, or replaying a form outcome: not even the browser keeps it. */
    PERSONAL: 'private, no-store',
    /** Anonymous: the browser may keep it for back/forward but revalidates. */
    ANONYMOUS: 'private, no-cache',
} as const

/** What the request carries into the render. */
export type Prelude =
    /** Answer with this instead of rendering (an auth redirect). */
    | { readonly _tag: 'Respond'; readonly response: Response }
    | {
          readonly _tag: 'Render'
          /** `locals.session`: resolved or a lazy lookup. */
          readonly session: SessionSlot
          /** The form outcome to replay on this page, if any. */
          readonly formFlash: FormFlash | undefined
          /** The request had a flash cookie: clear it on the response. */
          readonly clearFlash: boolean
      }

/**
 * Runs before render / dispatch for a classified request.
 *
 * @param sessions - the app's sessions (none: every request is signed out)
 * @param db - the sessions database, called only when the lookup runs
 * @param signInLocation - where an unauthenticated request for a URL goes
 */
export async function prepareRequest({
    request,
    kind,
    nowMs,
    sessions,
    db,
    signInLocation,
}: {
    request: Request
    kind: PathKind
    nowMs: number
    sessions: Sessions<unknown> | undefined
    db: () => D1Binding
    signInLocation: (url: URL) => string
}): Promise<Prelude> {
    if (kind._tag === 'NotFoundStatic') {
        return {
            _tag: 'Render',
            session: SIGNED_OUT,
            formFlash: undefined,
            clearFlash: false,
        }
    }
    let session: SessionSlot = sessions
        ? sessions.lazy(request, db, nowMs)
        : SIGNED_OUT
    if (kind._tag === 'Page' && kind.route.auth === 'required') {
        session = await resolveSlot(session)
        if (session._tag === 'SignedOut') {
            return {
                _tag: 'Respond',
                response: signInRedirect(signInLocation(new URL(request.url))),
            }
        }
    }
    if (kind._tag === 'ServerFunction') {
        return {
            _tag: 'Render',
            session,
            formFlash: undefined,
            clearFlash: false,
        }
    }
    const flash = await readFormFlash(request)
    return {
        _tag: 'Render',
        session,
        formFlash: flash.flash,
        clearFlash: flash.present,
    }
}

/** The redirect for an unauthenticated request to an `auth: "required"` page. */
export function signInRedirect(location: string): Response {
    return new Response(null, {
        status: 303,
        headers: {
            ...BASE_HEADERS,
            Location: location,
            'Cache-Control': 'no-store',
        },
    })
}

/** The page response's cache header and flash clearing (mutates the fresh response's headers). */
export function finishPage({
    response,
    prelude,
}: {
    readonly response: Response
    readonly prelude: Prelude
}): Response {
    if (prelude._tag === 'Respond') return response
    // Judged by the cookie, not the lookup: a page that never read the
    // session still may not be kept when a session cookie came with it.
    const personal = prelude.session._tag !== 'SignedOut' || prelude.clearFlash
    response.headers.set(
        'Cache-Control',
        personal ? PAGE_CACHE_CONTROL.PERSONAL : PAGE_CACHE_CONTROL.ANONYMOUS
    )
    if (prelude.clearFlash) clearFormFlash(response)
    return response
}

/**
 * A finished page's prepared status (404, 410 or a probe's 404), and
 * `private, no-store` on every page a route guard ran for.
 */
export function finishGuardedPage({
    response,
    status,
    guarded,
}: {
    readonly response: Response
    readonly status: number
    readonly guarded: boolean
}): Response {
    if (guarded)
        response.headers.set('Cache-Control', PAGE_CACHE_CONTROL.PERSONAL)
    return status === 200 ? response : withStatus({ response, status })
}

/**
 * Safety net for anything else the Worker answers: a response with no
 * `Cache-Control` gets `no-store`, so Workers Cache never applies its
 * heuristic TTL to it.
 */
export function ensureCacheControl(response: Response): Response {
    if (response.headers.has('Cache-Control') || response.status === 101)
        return response
    const copy = new Response(response.body, response)
    copy.headers.set('Cache-Control', 'no-store')
    return copy
}
