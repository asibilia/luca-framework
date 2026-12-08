import { describe, expect, it } from 'bun:test'

import { themeCookie } from './index.ts'

const PROD = new URL('https://example.com/settings')
const LOCAL = new URL('http://localhost:5173/settings')

describe('themeCookie', () => {
    it('sets light or dark for a year, Secure except on a local http URL, never HttpOnly', () => {
        expect(themeCookie({ url: PROD, theme: 'dark' })).toBe(
            'ui_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Secure'
        )
        expect(themeCookie({ url: LOCAL, theme: 'light' })).toBe(
            'ui_theme=light; Path=/; Max-Age=31536000; SameSite=Lax'
        )
    })

    it('auto clears the cookie with an empty value and Max-Age=0', () => {
        expect(themeCookie({ url: PROD, theme: 'auto' })).toBe(
            'ui_theme=; Path=/; Max-Age=0; SameSite=Lax; Secure'
        )
        expect(themeCookie({ url: LOCAL, theme: 'auto' })).toBe(
            'ui_theme=; Path=/; Max-Age=0; SameSite=Lax'
        )
    })
})
