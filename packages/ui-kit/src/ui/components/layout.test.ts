import { describe, expect, test } from 'bun:test'

import { renderHtml } from '../../test/index.ts'

// Plain `bun test` has no Solid preload, so compile the views with the kit's
// own preload before importing them.
await import('../../test/solid-preload.ts')
const { DocumentShell } = await import('../index.ts')

const shell = () => DocumentShell({ lang: 'en', children: 'Hello' })

/** The attributes of the rendered `<html>` element, by name. */
function htmlAttributes(request?: Request): Record<string, string> {
    const page = renderHtml({ view: shell, state: null, request })
    const tag = /<html\b[^>]*>/.exec(page.html)?.[0] ?? ''
    const attributes: Record<string, string> = {}
    for (const match of tag.matchAll(/\s([a-z-]+)(?:="([^"]*)")?/g))
        attributes[match[1] ?? ''] = match[2] ?? ''
    return attributes
}

describe('DocumentShell: the ui_theme cookie', () => {
    test('writes data-theme on html from the request cookie, and none for a request with no cookie or no request', () => {
        const request = new Request('https://example.com/', {
            headers: { Cookie: 'ui_theme=light' },
        })
        expect(htmlAttributes(request)).toEqual({
            lang: 'en',
            'data-theme': 'light',
        })
        expect(
            htmlAttributes(new Request('https://example.com/'))
        ).not.toHaveProperty('data-theme')
        expect(htmlAttributes()).not.toHaveProperty('data-theme')
        expect(htmlAttributes()).toHaveProperty('lang', 'en')
    })
})
