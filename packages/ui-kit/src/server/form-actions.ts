import {
    clearFlashCookie,
    getRequestEvent,
    hasFlashCookie,
    respond,
} from '@solidjs/web'
import {
    configureServerFunctionsServer,
    decodeFlashCookie,
    encodeFlashCookie,
} from '@solidjs/web/server-functions/server'

import { type Result } from '../logic/result.ts'
import { SERVER_BODY_CEILING } from '../logic/upload-file.ts'

/**
 * Forms without JS: the server half of the kit `<Form>`.
 */

// ---------------------------------------------------------------------------
// Forms without JS: the server half of the kit's `<Form>`.
// ---------------------------------------------------------------------------

/**
 * Reserved fields the kit `<Form>` adds to a no-JS form post. They steer
 * the redirect and never reach the mutation's input (`_`-prefixed fields
 * are dropped before decoding).
 *
 * - `_return`: the page the form is on (path + search). The redirect back
 *   after a failure (and after success without `_next`). Needed because
 *   pages send `Referrer-Policy: no-referrer`, so the browser sends no
 *   `Referer` to redirect back to.
 * - `_next`: where to go after an `Ok` result (e.g. the sign-in page's
 *   `?next=`). Optional.
 *
 * Both must be same-origin paths (`/...`); anything else is ignored.
 */
export const FORM_FIELD = {
    RETURN_TO: '_return',
    NEXT: '_next',
} as const

export type FormField = (typeof FORM_FIELD)[keyof typeof FORM_FIELD]

/**
 * A same-origin path (`/x?y#z`) from untrusted input, or `undefined`.
 * Refuses absolute URLs, protocol-relative `//host`, backslash tricks and
 * anything that resolves to another origin, so `?next=` and form fields
 * can't become open redirects.
 *
 * @example
 * ```ts
 * safeLocalPath({ raw: "/account?tab=1", origin: "https://app.example" }); // "/account?tab=1"
 * safeLocalPath({ raw: "//evil.example", origin: "https://app.example" }); // undefined
 * ```
 */
export function safeLocalPath({
    raw,
    origin,
}: {
    readonly raw: unknown
    readonly origin: string
}): string | undefined {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2048)
        return undefined
    if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\'))
        return undefined
    try {
        const url = new URL(raw, origin)
        if (url.origin !== origin) return undefined
        return `${url.pathname}${url.search}${url.hash}`
    } catch {
        return undefined
    }
}

/** A `Location` (absolute or relative) as a same-origin path, or `undefined` if it leaves the origin. */
function sameOriginPath(
    location: string | null,
    origin: string
): string | undefined {
    if (!location) return undefined
    try {
        const target = new URL(location, origin)
        if (target.origin !== origin) return undefined
        return safeLocalPath({
            raw: `${target.pathname}${target.search}${target.hash}`,
            origin,
        })
    } catch {
        return undefined
    }
}

/** Whether `request` is a browser form post (urlencoded or multipart, no scripted body tag). */
export function isFormPost(request: Request): boolean {
    if (request.method !== 'POST') return false
    const type = request.headers.get('content-type') ?? ''
    return (
        type.startsWith('application/x-www-form-urlencoded') ||
        type.startsWith('multipart/form-data')
    )
}

/** What a form post's mutation produced, as replayed on the page after the redirect. */
export type FormFlashOutcome =
    /** The mutation returned (a kit `Result`: `Ok`, or `Err` with e.g. `ValidationFailed.field_errors`). */
    | { readonly _tag: 'Returned'; readonly result: unknown }
    /** The mutation threw (a defect; sanitized, no details). */
    | { readonly _tag: 'Thrown' }
    /** The outcome was too big for the 4 KB cookie; only "it happened" survives. */
    | { readonly _tag: 'Truncated' }

/**
 * The one-shot outcome of a no-JS form post, read from Solid's encrypted
 * flash cookie on the page render right after the redirect, and put on
 * `getRequestEvent().locals.formFlash` (by the Worker and the dev
 * middleware). The kit `<Form>` whose action is `action` shows it: the
 * submitted values back in the inputs and the field errors next to them.
 */
export interface FormFlash {
    /** The server function's form action (`fn.url`, `/_server/<id>`): which `<Form>` it belongs to. */
    readonly action: string
    /** The submitted fields (reserved `_` fields and files left out); last value wins per name. */
    readonly values: Readonly<Record<string, string>>
    readonly outcome: FormFlashOutcome
}

/**
 * A form body as Solid hands it to the server function: `URLSearchParams`
 * for `application/x-www-form-urlencoded`, `FormData` for multipart.
 * `undefined` for anything else.
 */
export function formBodyOf(
    value: unknown
): FormData | URLSearchParams | undefined {
    if (
        typeof URLSearchParams !== 'undefined' &&
        value instanceof URLSearchParams
    )
        return value
    if (typeof FormData !== 'undefined' && value instanceof FormData)
        return value
    return undefined
}

/** A flash's input (the form body, decoded back by Solid) as field values. */
function flashValues(input: unknown): Record<string, string> {
    const values: Record<string, string> = {}
    const body = formBodyOf(Array.isArray(input) ? input[0] : undefined)
    if (!body) return values
    for (const [name, value] of body.entries()) {
        if (typeof value !== 'string' || name.startsWith('_')) continue
        values[name] = value
    }
    return values
}

/**
 * Reads (and validates) the request's flash cookie. Returns the
 * {@link FormFlash} and whether a flash cookie was present at all (the
 * caller then clears it with `clearFlashCookie()` on the response, even
 * when it did not decode: tampered, expired key, other build).
 *
 * @example
 * ```ts
 * const flash = await readFormFlash(request);
 * locals.formFlash = flash.flash; // undefined when none
 * if (flash.present) response.headers.append("Set-Cookie", clearFlashCookie());
 * ```
 */
export async function readFormFlash(request: Request): Promise<{
    readonly present: boolean
    readonly flash: FormFlash | undefined
}> {
    const cookie = request.headers.get('cookie')
    if (!hasFlashCookie(cookie)) return { present: false, flash: undefined }
    const submission = await decodeFlashCookie(cookie)
    if (!submission) return { present: true, flash: undefined }
    const outcome: FormFlashOutcome = submission.truncated
        ? { _tag: 'Truncated' }
        : 'error' in submission && submission.error !== undefined
          ? { _tag: 'Thrown' }
          : { _tag: 'Returned', result: submission.result }
    return {
        present: true,
        flash: {
            action: submission.url,
            values: flashValues(submission.input),
            outcome,
        },
    }
}

/** Clears the flash cookie on a (mutable) page response after its render read the flash. */
export function clearFormFlash(response: Response): Response {
    response.headers.append('Set-Cookie', clearFlashCookie())
    return response
}

/**
 * Installs {@link formActionHandler} as Solid's `handleNoJS`, and raises
 * Solid's server-function body limit (1 MiB by default) to the kit's
 * `SERVER_BODY_CEILING`, so an `uploadFile` up to the 10 MiB ceiling
 * reaches its function. The Worker keeps 1 MiB for every other call
 * (`worker/server-body.ts`). Call once from the app's server-functions
 * setup module (`serverFunctions.serverSetup`).
 */
export function installFormActions(): void {
    configureServerFunctionsServer({
        handleNoJS: formActionHandler,
        bodySizeLimit: SERVER_BODY_CEILING,
    })
}

const REDIRECT_STATUSES: ReadonlySet<number> = new Set([
    301, 302, 303, 307, 308,
])

/**
 * The kit's no-JS form protocol, installed as Solid's `handleNoJS`
 * (`configureServerFunctionsServer({ handleNoJS: formActionHandler })` in
 * the app's server-functions setup module). Solid calls it for every call
 * at a server function's bare address (`fn.url`), which is what a
 * `<form method="post" action={fn.url}>` posts to.
 *
 * Form posts (urlencoded / multipart):
 * - The function ran with the form body as its one argument
 *   (`URLSearchParams` for urlencoded, `FormData` for multipart) (the app's
 *   `decodeInput` turns it into the input object; `_` fields dropped).
 * - Answer: `303 See Other`, `Cache-Control: no-store`, plus Solid's
 *   encrypted one-shot flash cookie (60 s) carrying the submitted fields and
 *   the outcome (see {@link readFormFlash}). Cookies the function set (via
 *   `respond(value, { headers: { "Set-Cookie": ... } })`, e.g. sign-in) are
 *   kept.
 * - Where: an `Ok` result goes to `_next` if given, else `_return`; an
 *   `Err` result or a throw goes to `_return`; with neither, `/`. A
 *   `Response` the function returned or threw (`redirect(...)`) wins when it
 *   carries a same-origin `Location`.
 *
 * Anything else at the bare address (raw HTTP, non-form bodies) gets the
 * outcome as JSON (`500` when it threw), no redirect.
 */
export async function formActionHandler(
    result: unknown,
    request: Request,
    args: unknown[],
    thrown?: boolean
): Promise<Response> {
    if (!isFormPost(request)) {
        return Response.json(
            thrown ? { _tag: 'Unexpected' } : (result ?? null),
            {
                status: thrown ? 500 : 200,
                headers: { 'Cache-Control': 'no-store' },
            }
        )
    }
    const url = new URL(request.url)
    const form = formBodyOf(args[0])
    const back =
        safeLocalPath({
            raw: form?.get(FORM_FIELD.RETURN_TO),
            origin: url.origin,
        }) ?? '/'
    const headers = new Headers({ 'Cache-Control': 'no-store' })

    if (result instanceof Response) {
        for (const cookie of result.headers.getSetCookie())
            headers.append('Set-Cookie', cookie)
        const location = sameOriginPath(
            result.headers.get('Location'),
            url.origin
        )
        headers.set('Location', location ?? back)
        const status =
            location && REDIRECT_STATUSES.has(result.status)
                ? result.status
                : 303
        return new Response(null, { status, headers })
    }

    const succeeded =
        !thrown &&
        typeof result === 'object' &&
        result !== null &&
        (result as { readonly _tag?: unknown })._tag === 'Ok'
    const next = succeeded
        ? safeLocalPath({ raw: form?.get(FORM_FIELD.NEXT), origin: url.origin })
        : undefined
    headers.set('Location', next ?? back)
    if (result !== undefined) {
        const flash = await encodeFlashCookie(
            url.pathname,
            result,
            args,
            thrown
        )
        if (flash !== null) headers.append('Set-Cookie', flash)
    }
    return new Response(null, { status: 303, headers })
}
