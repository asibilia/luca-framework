import { isServerFunctionPath } from './page-routes.ts'
import { BASE_HEADERS } from './security.ts'

import { SERVER_BODY_CEILING } from '../logic/upload-file.ts'

/**
 * The Worker's bounds on a server function's request body, checked before
 * Solid reads it. `installFormActions` raises Solid's own `bodySizeLimit`
 * (1 MiB by default) to `SERVER_BODY_CEILING` for every call, so an
 * `uploadFile` up to the kit's 10 MiB ceiling gets through. Solid buffers
 * and decodes a body before any app code runs, so the Worker keeps the
 * 1 MiB bound for every call that isn't a file upload:
 *
 * - a `/_server` POST whose `Content-Length` is over `SERVER_BODY_CEILING`:
 *   413;
 * - Solid's one-`File` body (one-file form data with its `File` body
 *   format, what `uploadFile` sends): passed on;
 * - any other body over `SERVER_CALL_MAX_BYTES`: 413, by its
 *   `Content-Length` or, with none, by reading at most that many bytes.
 */

/** The body bound of a server-function call that isn't a file upload: Solid's default, 1 MiB. */
export const SERVER_CALL_MAX_BYTES = 1_048_576

/** Solid's server-function body format header, and its value for one `File` argument. */
const BODY_FORMAT_HEADER = 'X-Server-Function-Format'
const FILE_BODY_FORMAT = '5'

/** What the Worker does with a request: pass it on (maybe a buffered copy) or refuse it. */
export type BoundedRequest =
    | { readonly _tag: 'Pass'; readonly request: Request }
    | { readonly _tag: 'Refuse'; readonly response: Response }

function refuse(message: string): BoundedRequest {
    const response = new Response(message, {
        status: 413,
        headers: {
            ...BASE_HEADERS,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    })
    return { _tag: 'Refuse', response }
}

/** Is `request` Solid's one-`File` upload body? */
function isFileUpload(request: Request): boolean {
    const type = (request.headers.get('Content-Type') ?? '').toLowerCase()
    return (
        type.startsWith('multipart/form-data') &&
        request.headers.get(BODY_FORMAT_HEADER) === FILE_BODY_FORMAT
    )
}

/** The bytes of `body` if there are at most `limit` of them, else `undefined`. */
async function bytesWithin(
    body: ReadableStream<Uint8Array>,
    limit: number
): Promise<Uint8Array<ArrayBuffer> | undefined> {
    const reader = body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > limit) {
            await reader.cancel()
            return undefined
        }
        chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let at = 0
    for (const chunk of chunks) {
        bytes.set(chunk, at)
        at += chunk.byteLength
    }
    return bytes
}

/**
 * The request as the Worker passes it on, or its 413 (see above). A
 * server-function body with no `Content-Length` that isn't an upload is
 * read here, and passed on as a copy of the request with those bytes.
 */
export async function boundServerBody(
    request: Request
): Promise<BoundedRequest> {
    const pass: BoundedRequest = { _tag: 'Pass', request }
    if (request.method !== 'POST') return pass
    if (!isServerFunctionPath(new URL(request.url).pathname)) return pass
    const length = request.headers.get('Content-Length')
    const declared =
        length !== null && /^\d+$/.test(length) ? Number(length) : undefined
    if (declared !== undefined && declared > SERVER_BODY_CEILING) {
        return refuse(
            `upload: the request body is over ${SERVER_BODY_CEILING} bytes.`
        )
    }
    if (request.body === null || isFileUpload(request)) return pass
    const overCall = `server function: the request body is over ${SERVER_CALL_MAX_BYTES} bytes; only a file upload may be larger.`
    if (declared !== undefined) {
        return declared > SERVER_CALL_MAX_BYTES ? refuse(overCall) : pass
    }
    const bytes = await bytesWithin(request.body, SERVER_CALL_MAX_BYTES)
    if (bytes === undefined) return refuse(overCall)
    return {
        _tag: 'Pass',
        request: new Request(request.url, {
            method: request.method,
            headers: request.headers,
            signal: request.signal,
            body: bytes,
        }),
    }
}
