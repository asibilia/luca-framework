import { PAGE_CACHE_CONTROL } from './request-prelude.ts'
import { BASE_HEADERS } from './security.ts'

import type {
    GuardAnswer,
    GuardRedirectStatus,
    GuardRoute,
} from '../server/guard.ts'

/** What the Worker does with a guard's answer. */
export type GuardOutcome =
    /** Send this instead of rendering (a redirect or sign-in), with its status. */
    | {
          readonly _tag: 'Respond'
          readonly response: Response
          readonly status: GuardRedirectStatus
      }
    /** Render the matched page or the NotFound page with this status. */
    | {
          readonly _tag: 'Render'
          readonly page: 'Matched' | 'NotFound'
          readonly status: 200 | 404 | 410
      }

/** An empty redirect, never kept by any cache. */
function redirectOutcome({
    location,
    status,
}: {
    readonly location: string
    readonly status: GuardRedirectStatus
}): GuardOutcome {
    const response = new Response(null, {
        status,
        headers: {
            ...BASE_HEADERS,
            Location: location,
            'Cache-Control': PAGE_CACHE_CONTROL.PERSONAL,
        },
    })
    return { _tag: 'Respond', response, status }
}

/**
 * Turns a guard's answer into a response or a render. With no route a
 * render stays the NotFound page (404, or 410), so a guard can't turn an
 * unknown path into a 200.
 *
 * @param signInLocation - where a `SignIn` answer goes (as for `auth: "required"`)
 */
export function guardOutcome({
    answer,
    url,
    route,
    signInLocation,
}: {
    readonly answer: GuardAnswer
    readonly url: URL
    readonly route: GuardRoute
    readonly signInLocation: (url: URL) => string
}): GuardOutcome {
    switch (answer._tag) {
        case 'Render':
            if (route._tag === 'Page') {
                return {
                    _tag: 'Render',
                    page: 'Matched',
                    status: answer.status,
                }
            }
            return {
                _tag: 'Render',
                page: 'NotFound',
                status: answer.status === 410 ? 410 : 404,
            }
        case 'NotFound':
            return { _tag: 'Render', page: 'NotFound', status: 404 }
        case 'Redirect':
            return redirectOutcome({
                location: new URL(answer.to, url).href,
                status: answer.status,
            })
        case 'SignIn':
            return redirectOutcome({
                location: signInLocation(url),
                status: 303,
            })
    }
}
