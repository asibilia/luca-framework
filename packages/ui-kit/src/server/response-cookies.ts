import { Context, Effect, Layer } from 'effect'

interface ResponseCookiesShape {
    /** This call's request URL (cookie `Secure` / name depend on it). */
    readonly requestUrl: URL
    /** Adds a `Set-Cookie` to this call's response. */
    readonly set: (cookie: string) => Effect.Effect<void>
}

/**
 * Cookies a server function sets on its own response (sign-in, sign-out),
 * provided per call. The runner (`createRunner`) collects them and returns
 * the result through Solid's `respond(value, { headers })`, so they ride on
 * a scripted call's response and on a no-JS form post's 303 alike.
 */
export class ResponseCookies extends Context.Service<
    ResponseCookies,
    ResponseCookiesShape
>()('@alecsibilia/ui-kit/server/ResponseCookies') {
    /** A layer that appends every cookie to `sink`. */
    static layer(
        requestUrl: URL,
        sink: string[]
    ): Layer.Layer<ResponseCookies> {
        return Layer.succeed(
            ResponseCookies,
            ResponseCookies.forCall(requestUrl, sink)
        )
    }

    /** The service value for one call. */
    static forCall(requestUrl: URL, sink: string[]): ResponseCookiesShape {
        return {
            requestUrl,
            set: (cookie) => Effect.sync(() => void sink.push(cookie)),
        }
    }
}

/** Response headers carrying `cookies` (what the runner attaches to a call's response). */
export function cookieHeaders(cookies: readonly string[]): [string, string][] {
    return cookies.map((cookie) => ['Set-Cookie', cookie])
}
