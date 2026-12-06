import { getRequestEvent, respond } from '@solidjs/web'
import { Effect, Layer } from 'effect'

/**
 * The current request, for app server code (which may not import Solid):
 * its locals, URL and headers, and response headers on a returned value.
 */

/**
 * The current request's `locals` bag, where the Worker entry puts the
 * request's `env` (bindings) and `ctx` (`handleRequest(request, { event: {
 * locals: { env, ctx } } })`). Server functions read it per call to build
 * their Effect Layer, so no Layer holding bindings lives at module level.
 *
 * Throws outside a request scope (a module top level, a test that calls a
 * server function directly): there are no bindings to hand out there.
 *
 * @example
 * ```ts
 * const env = parseEnv(requestLocals().env);
 * return runEffectResult({ effect: program, layer: makeLayer(env) });
 * ```
 */
export function requestLocals(): Readonly<Record<string, unknown>> {
    const event = getRequestEvent()
    if (!event) {
        throw new Error('requestLocals() called outside a request scope')
    }
    return event.locals as Readonly<Record<string, unknown>>
}

// ---------------------------------------------------------------------------
// Request / response helpers for app server code (which may not import Solid).
// ---------------------------------------------------------------------------

/** Cookie header parsing and `Set-Cookie` serialization (Solid's). */
export {
    parseCookieHeader,
    serializeCookie,
    type CookieOptions,
} from '@solidjs/web'

/**
 * The current request's URL (outside a request scope, `http://localhost/`).
 *
 * @example
 * ```ts
 * sessionCookie({ url: requestUrl(), token });
 * ```
 */
export function requestUrl(): URL {
    return new URL(getRequestEvent()?.request.url ?? 'http://localhost/')
}

/**
 * One header of the current request (`undefined` outside a request scope or
 * when absent). For app server code that may not import Solid.
 *
 * @example
 * ```ts
 * const ip = requestHeader("CF-Connecting-IP") ?? "local";
 * ```
 */
export function requestHeader(name: string): string | undefined {
    return getRequestEvent()?.request.headers.get(name) ?? undefined
}

/**
 * A server function's return value with response headers attached (Solid's
 * `respond`): callers (scripted, in-process, no-JS form posts) still get the
 * value; the HTTP response carries the headers.
 *
 * @example
 * ```ts
 * return withResponseHeaders({ value: result, headers: [["Cache-Control", "private, no-store"]] });
 * ```
 */
export function withResponseHeaders<T>({
    value,
    headers,
}: {
    readonly value: T
    readonly headers: readonly (readonly [string, string])[]
}): T {
    if (headers.length === 0) return value
    return respond(value, {
        headers: headers.map(([name, v]) => [name, v] as [string, string]),
    })
}
