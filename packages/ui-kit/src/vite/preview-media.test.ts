import { describe, expect, test } from 'bun:test'

import { withPreviewMedia } from './preview-media-client.ts'
import {
    PREVIEW_MEDIA_PATH,
    previewMediaEntryLines,
    previewMediaOrigin,
} from './preview-media.ts'

describe('previewMediaOrigin (#45)', () => {
    test('takes an http or https origin on this machine, with or without a port', () => {
        expect(previewMediaOrigin('http://127.0.0.1:5179')).toBe(
            'http://127.0.0.1:5179'
        )
        expect(previewMediaOrigin('http://localhost:8080/')).toBe(
            'http://localhost:8080'
        )
        expect(previewMediaOrigin('https://localhost')).toBe(
            'https://localhost'
        )
    })

    test('refuses any other host, a path, or something that is not a URL', () => {
        for (const value of [
            'https://media.example.com',
            'http://10.0.0.2:5179',
            'http://127.0.0.1:5179/pictures',
            'file:///tmp',
            'localhost:5179',
        ])
            expect({ value, origin: previewMediaOrigin(value) }).toEqual({
                value,
                origin: undefined,
            })
    })
})

describe('withPreviewMedia (#45)', () => {
    const seen: Request[] = []
    const media = async (request: Request) => {
        seen.push(request)
        return new Response('png bytes', {
            status: 200,
            headers: { 'content-type': 'image/png', 'set-cookie': 'a=b' },
        })
    }
    const app = async (_request: Request) => new Response('the app')
    const fetchHandler = withPreviewMedia({
        handler: app,
        origin: 'http://127.0.0.1:5179',
        fetchMedia: media,
    })

    test('a GET under the media path is fetched from the local origin, same-origin for the page', async () => {
        const response = await fetchHandler(
            new Request(
                `https://app.test${PREVIEW_MEDIA_PATH}sprites/25.png?v=2`,
                {
                    headers: { cookie: 'session=secret', accept: 'image/png' },
                }
            )
        )
        expect(await response.text()).toBe('png bytes')
        expect(response.headers.get('content-type')).toBe('image/png')
        expect(response.headers.get('set-cookie')).toBeNull()
        expect(response.headers.get('cache-control')).toBe('no-store')
        const sent = seen.at(-1)
        expect(sent?.url).toBe('http://127.0.0.1:5179/sprites/25.png?v=2')
        expect(sent?.headers.get('cookie')).toBeNull()
        expect(sent?.headers.get('accept')).toBe('image/png')
    })

    test('any other path goes to the app; a POST to the media path is refused', async () => {
        expect(
            await (await fetchHandler(new Request('https://app.test/'))).text()
        ).toBe('the app')
        const post = await fetchHandler(
            new Request(`https://app.test${PREVIEW_MEDIA_PATH}x.png`, {
                method: 'POST',
            })
        )
        expect(post.status).toBe(405)
    })

    test('the generated entry lines wrap the fetch handler with the given origin', () => {
        const lines = previewMediaEntryLines('http://127.0.0.1:5179').join('\n')
        expect(lines).toContain('withPreviewMedia')
        expect(lines).toContain('"http://127.0.0.1:5179"')
    })
})
