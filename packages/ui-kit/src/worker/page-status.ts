import type { Effect } from 'effect'

import type { PathKind } from './page-routes.ts'

import { routeEntryFor, type RouteTable } from '../logic/route-table.ts'

/**
 * The HTTP status of a page whose primary data may not exist
 * (`/plans/<unknown-id>` must be a 404, not a 200 with an error panel).
 *
 * Why a probe before render, not the render itself: a streamed page sends
 * its status with the shell, before any `<Query>` has resolved. So the
 * Worker asks a cheap question first: does the page's primary record
 * exist? One indexed read, awaited (I/O, not CPU) before the render; the
 * page still renders normally (its `<Query>` shows the typed not-found
 * error), only the status changes.
 *
 * A route with a probe (the server app's `status`) gets one; every other
 * page is 200. A probe that fails says 200: a wrong 404 would be worse.
 */

type Params = Readonly<Record<string, string>>

/** Per route tag: does the page's primary record exist? */
export type StatusProbes<R> = {
    readonly [tag: string]: (params: Params) => Effect.Effect<boolean, never, R>
}

/**
 * 404 when `kind` is a page with a probe and its primary record is missing,
 * else 200.
 *
 * @param run - runs a probe over `env` (the app runner's `runWithEnv`)
 */
export async function pageStatus<R>({
    kind,
    url,
    routes,
    probes,
    run,
}: {
    kind: PathKind
    url: string
    routes: RouteTable
    probes: StatusProbes<R> | undefined
    run: (
        program: Effect.Effect<boolean, never, R>
    ) => Promise<
        | { readonly _tag: 'Ok'; readonly value: boolean }
        | { readonly _tag: 'Err' }
    >
}): Promise<200 | 404> {
    if (kind._tag !== 'Page') return 200
    const probe = probes?.[kind.route.tag]
    if (probe === undefined) return 200
    const match = routeEntryFor({ table: routes, url })
    const params: Params =
        'params' in match.route ? (match.route.params as Params) : {}
    try {
        const exists = await run(probe(params))
        return exists._tag === 'Ok' && !exists.value ? 404 : 200
    } catch {
        return 200
    }
}
