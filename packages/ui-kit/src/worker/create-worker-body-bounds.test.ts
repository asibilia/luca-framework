import { describe, expect, it } from 'bun:test'

import { createWorker, type RenderHandler } from './create-worker.ts'

import {
    fixtureEnv,
    fixtureServerApp,
} from '../../testing/worker-fixture-app.ts'

/**
 * A Worker whose `render` stands in for Solid's server-function handler:
 * it keeps each request that reaches it, body unread, and answers 200.
 */
function serverCallWorker() {
    const received: Request[] = []
    const render: RenderHandler = async (request) => {
        received.push(request)
        return new Response('ok', { headers: { 'Content-Type': 'text/plain' } })
    }
    const app = createWorker({ app: fixtureServerApp(), render })
    return {
        received,
        fetch: (request: Request) =>
            app.fetch(request, fixtureEnv(), { waitUntil: () => {} }),
    }
}

/** A request body sent as a stream of these chunks, with no `Content-Length`. */
function chunkedBody(chunks: readonly string[]): ReadableStream<Uint8Array> {
    const left = chunks.map((chunk) => new TextEncoder().encode(chunk))
    return new ReadableStream<Uint8Array>({
        pull(controller) {
            const next = left.shift()
            if (next === undefined) controller.close()
            else controller.enqueue(next)
        },
    })
}

const SERVER_URL = 'http://127.0.0.1:4849/_server?id=notes-save'

/** Solid's form key for a server function's one `File` argument. */
const FILE_FORM_KEY = '__server_function_file__'

/** Expects the 413 for a server-function body over 1 MiB that isn't an upload. */
async function expectCallRefused(response: Response): Promise<void> {
    expect(response.status).toBe(413)
    expect(await response.text()).toBe(
        'server function: the request body is over 1048576 bytes; only a file upload may be larger.'
    )
    expect(response.headers.get('Content-Type')).toBe(
        'text/plain; charset=utf-8'
    )
    expect(response.headers.get('Cache-Control')).toBe('no-store')
}

describe('createWorker server-function body bounds', () => {
    it('refuses a /_server POST over 1048576 bytes that is not a file upload with a 413 before the server function runs; 1048576 bytes reach it', async () => {
        const w = serverCallWorker()
        const over = JSON.stringify('x'.repeat(1_048_575))
        const overRequest = new Request(SERVER_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': String(over.length),
            },
            body: over,
        })
        expect(overRequest.headers.get('Content-Length')).toBe('1048577')
        await expectCallRefused(await w.fetch(overRequest))
        expect(w.received).toEqual([])

        const atLimit = JSON.stringify('y'.repeat(1_048_574))
        const passed = await w.fetch(
            new Request(SERVER_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': String(atLimit.length),
                },
                body: atLimit,
            })
        )
        expect(passed.status).toBe(200)
        expect(w.received).toHaveLength(1)
        const body = await w.received[0]?.text()
        expect(body?.length).toBe(1_048_576)
        expect(body === atLimit).toBe(true)
    })

    it("passes Solid's one-file upload over 1048576 bytes (multipart form data with X-Server-Function-Format: 5) to the server function; the same form data without that header is a 413", async () => {
        const w = serverCallWorker()
        const form = new FormData()
        form.append(
            FILE_FORM_KEY,
            new File([new Uint8Array(2_097_152).fill(7)], 'game.sav')
        )
        const upload = new Request(SERVER_URL, {
            method: 'POST',
            headers: { 'X-Server-Function-Format': '5' },
            body: form,
        })
        expect(upload.headers.get('Content-Type')).toStartWith(
            'multipart/form-data'
        )
        expect((await w.fetch(upload)).status).toBe(200)
        expect(w.received).toHaveLength(1)
        const arrived = (await w.received[0]?.formData())?.get(FILE_FORM_KEY)
        if (!(arrived instanceof File)) {
            throw new Error(
                'the upload reached the server function with no file'
            )
        }
        expect(arrived.name).toBe('game.sav')
        expect(arrived.size).toBe(2_097_152)
        const bytes = new Uint8Array(await arrived.arrayBuffer())
        expect(bytes.every((byte) => byte === 7)).toBe(true)

        await expectCallRefused(
            await w.fetch(
                new Request(SERVER_URL, { method: 'POST', body: form })
            )
        )
        expect(w.received).toHaveLength(1)
    })

    it('reads a /_server POST with no Content-Length up to 1048576 bytes: one byte more is a 413, and a body of exactly 1048576 bytes reaches the server function whole', async () => {
        const w = serverCallWorker()
        const tooLong = new Request(SERVER_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: chunkedBody(['a'.repeat(524_288), 'b'.repeat(524_289)]),
        })
        expect(tooLong.headers.get('Content-Length')).toBeNull()
        await expectCallRefused(await w.fetch(tooLong))
        expect(w.received).toEqual([])

        const passed = await w.fetch(
            new Request(SERVER_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: chunkedBody(['c'.repeat(524_288), 'd'.repeat(524_288)]),
            })
        )
        expect(passed.status).toBe(200)
        expect(w.received).toHaveLength(1)
        expect(w.received[0]?.headers.get('Content-Type')).toBe(
            'application/json'
        )
        const body = await w.received[0]?.text()
        expect(body?.length).toBe(1_048_576)
        expect(body === 'c'.repeat(524_288) + 'd'.repeat(524_288)).toBe(true)
    })
})
