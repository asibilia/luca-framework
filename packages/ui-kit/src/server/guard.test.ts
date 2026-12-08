import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'
import { Effect } from 'effect'

import { Guard, type GuardInput } from './index.ts'

const RULE = 'must be a path starting with one "/" or an https:// URL.'
const REFUSED = (to: string) => `guard: redirect target "${to}" ${RULE}`

const redirectTo = (to: string) => () => Guard.redirect({ to, status: 302 })

describe('Guard answers', () => {
    it('Guard.render() lets the page through with 200, or takes a 410', () => {
        const ok = Guard.render()
        const gone = Guard.render({ status: 410 })
        expect(ok).toEqual({ _tag: 'Render', status: 200 })
        expect(gone).toEqual({ _tag: 'Render', status: 410 })
    })

    it('Guard.redirect refuses "//evil.example"', () => {
        const to = '//evil.example'
        expect(redirectTo(to)).toThrow(REFUSED(to))
    })

    it('Guard.redirect refuses "https:evil"', () => {
        const to = 'https:evil'
        expect(redirectTo(to)).toThrow(REFUSED(to))
    })

    it('Guard.redirect refuses "javascript:x"', () => {
        const to = 'javascript:x'
        expect(redirectTo(to)).toThrow(REFUSED(to))
    })

    it('Guard.redirect refuses "http://example.com"', () => {
        const to = 'http://example.com'
        expect(redirectTo(to)).toThrow(REFUSED(to))
    })

    it('Guard.redirect refuses a tab or newline after the leading slash', () => {
        for (const to of ['/\t/evil.example', '/\n/evil.example']) {
            expect(redirectTo(to)).toThrow(REFUSED(to))
        }
    })

    it('GuardInput session is an Effect of SessionState', async () => {
        const signedOut = { _tag: 'SignedOut' } as const
        const session: GuardInput['session'] = Effect.succeed(signedOut)
        expect(await Effect.runPromise(session)).toEqual(signedOut)
    })

    it('the README /server row lists the guard names', () => {
        const path = join(import.meta.dir, '..', '..', 'README.md')
        const lines = readFileSync(path, 'utf8').split('\n')
        const row = lines.find((line) => line.startsWith('| `/server`')) ?? ''
        for (const name of ['Guard', 'GuardAnswer', 'GuardInput']) {
            expect(row).toContain(`\`${name}\``)
        }
        expect(row).toContain('`ServerGuard`')
    })
})
