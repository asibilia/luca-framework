import {
    handleServerFunctionRequest,
    registerServerFunction,
} from '@solidjs/web/server-functions/server'
import { describe, expect, it } from 'bun:test'
import { Layer } from 'effect'

import './form-actions-setup.ts'
import { runEffectResult } from './run-effect.ts'

import * as server from './index.ts'

/*
 * `decodeUpload` (`/server`): checks an uploaded file's name suffix, then
 * its size, before reading any byte, and gives the bytes as a `Uint8Array`.
 * Run through `runEffectResult`, so failures are the plain wire shapes.
 */

const SAVE_BYTES = 524_288

/** `size` bytes in a repeating pattern, so a copy can be compared byte for byte. */
function patterned(size: number): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(size)
    for (let i = 0; i < size; i += 1) bytes[i] = i % 251
    return bytes
}

/** A `File` whose every body reader counts its calls. */
function watchedFile({ name, size }: { name: string; size: number }) {
    const file = new File([new Uint8Array(size)], name)
    const reads: string[] = []
    for (const method of ['arrayBuffer', 'bytes', 'text', 'stream']) {
        Object.defineProperty(file, method, {
            value: () => {
                reads.push(method)
                throw new Error(`${method} must not be called`)
            },
        })
    }
    return { file, reads }
}

async function decode(raw: unknown) {
    const run = server.decodeUpload({
        accept: ['.dsv', '.sav'],
        maxBytes: 1_048_576,
    })
    return runEffectResult({ effect: run(raw), layer: Layer.empty })
}

describe('decodeUpload', () => {
    it('throws at the call for a maxBytes outside 1 to 10485760', () => {
        expect(() =>
            server.decodeUpload({ accept: ['.dsv'], maxBytes: 0 })
        ).toThrow(
            'decodeUpload: maxBytes must be a whole number from 1 to 10485760; got 0.'
        )
    })

    it('gives a 524288-byte game.dsv as its name, size and the same bytes in a Uint8Array', async () => {
        const bytes = patterned(SAVE_BYTES)
        const result = await decode(new File([bytes], 'game.dsv'))
        if (result._tag !== 'Ok') throw new Error(JSON.stringify(result))
        expect(result.value.name).toBe('game.dsv')
        expect(result.value.size).toBe(SAVE_BYTES)
        expect(result.value.bytes).toBeInstanceOf(Uint8Array)
        expect(result.value.bytes.length).toBe(SAVE_BYTES)
        expect(result.value.bytes).toEqual(bytes)
    })

    it('fails with FileTooLarge on a 2097152-byte big.dsv without reading the file', async () => {
        const watched = watchedFile({ name: 'big.dsv', size: 2_097_152 })
        expect(await decode(watched.file)).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'FileTooLarge',
                name: 'big.dsv',
                size: 2_097_152,
                max_bytes: 1_048_576,
                message:
                    'file "big.dsv" is 2097152 bytes; the limit is 1048576.',
            },
        })
        expect(watched.reads).toEqual([])
    })

    it('fails with FileTypeRefused on notes.txt and with ValidationFailed on a string', async () => {
        expect(await decode(new File(['hi'], 'notes.txt'))).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'FileTypeRefused',
                name: 'notes.txt',
                accept: ['.dsv', '.sav'],
                message: 'file "notes.txt" is not one of: .dsv, .sav.',
            },
        })
        expect(await decode('game.dsv')).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'ValidationFailed',
                message: 'upload: expected one file.',
                field_errors: [
                    { field: '', message: 'upload: expected one file.' },
                ],
            },
        })
    })
})

/*
 * The real path: Solid's own server-function handler, configured by the
 * kit's server setup module (what every surface imports before dispatch),
 * gets one file as `uploadFile` sends it: one-file form data with Solid's
 * File body format. Solid's default body limit is 1 MiB, so a file up to the
 * kit's 10,485,760-byte ceiling must still reach the function.
 */
describe("decodeUpload through Solid's server-function handler", () => {
    it('gets a 10485760-byte game.dsv past the 1 MiB default body limit and decodes it', async () => {
        const CEILING = 10_485_760
        const outcomes: unknown[] = []
        const receive = server.decodeUpload({
            accept: ['.dsv', '.sav'],
            maxBytes: CEILING,
        })
        const id = 'upload-test#receiveSave'
        registerServerFunction(id, async (raw: unknown) => {
            const result = await runEffectResult({
                effect: receive(raw),
                layer: Layer.empty,
            })
            outcomes.push(
                result._tag === 'Ok'
                    ? {
                          _tag: 'Ok',
                          name: result.value.name,
                          size: result.value.size,
                          length: result.value.bytes.length,
                      }
                    : result
            )
            return result._tag
        })

        const body = new FormData()
        body.append(
            '__server_function_file__',
            new File([patterned(CEILING)], 'game.dsv'),
            'game.dsv'
        )
        const response = await handleServerFunctionRequest(
            new Request(
                `http://localhost/_server/data/${encodeURIComponent(id)}`,
                {
                    method: 'POST',
                    headers: {
                        'Sec-Fetch-Site': 'same-origin',
                        'X-Server-Function-Format': '5',
                    },
                    body,
                }
            ),
            { provideEvent: (_event, run) => run() }
        )

        expect(response.status).toBe(200)
        expect(outcomes).toEqual([
            { _tag: 'Ok', name: 'game.dsv', size: CEILING, length: CEILING },
        ])
    })
})
