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

const isAuthRow = (line: string) => line.includes('`auth: "required"`')

const isServerRow = (line: string) => line.startsWith('| `/server`')

const guide = (name: string) =>
    readFileSync(join(import.meta.dir, '..', '..', 'docs', name), 'utf8')

/** The text of the `## ` section titled `title` (up to the next `## `). */
const sectionOf = (text: string, title: string) => {
    const start = text.indexOf(`\n## ${title}\n`)
    if (start === -1) return ''
    const rest = text.slice(start + 1)
    const end = rest.indexOf('\n## ', 1)
    return end === -1 ? rest : rest.slice(0, end)
}

describe('the guard in the guides', () => {
    it('the architecture guide has "Before render: auth, guard, status", the auth row names the guard, the rules guide gives the app the decision', () => {
        const architecture = guide('ui-kit-architecture.md')
        const section = sectionOf(
            architecture,
            'Before render: auth, guard, status'
        )
        for (const words of [
            "speculate: 'none'",
            "robots: 'noindex'",
            '/handoff',
            '/_server',
            'prerender',
            'form',
            'never writes',
        ]) {
            expect(section).toContain(words)
        }
        const table = sectionOf(architecture, 'One obvious way, task by task')
        const rows = table.split('\n')
        expect(rows.find(isAuthRow) ?? '').toContain('guard')

        const rules = guide('ui-kit-rules.md').replace(/\s+/g, ' ')
        expect(rules.toLowerCase()).toContain('the app owns the decision')
        expect(rules).toContain('guard')

        const readmeRows = guide('../README.md').split('\n')
        expect(readmeRows.find(isServerRow) ?? '').toContain('guard')
    })
})
