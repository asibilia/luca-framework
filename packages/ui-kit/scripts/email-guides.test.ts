import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/** The kit's guides and README on sending email (`Mailer`, `EmailNotSent`, `fakeMailer`). */
const KIT = join(import.meta.dir, '..')
const read = (path: string) => readFileSync(path, 'utf8')

/** The first line of `text` that starts with `prefix`, or `''`. */
const lineStarting = (text: string, prefix: string) =>
    text.split('\n').find((line) => line.startsWith(prefix)) ?? ''

describe('email in the docs', () => {
    it('the architecture guide has an Email section on Mailer.layer, prod-only sending and the owner onboarding the domain', () => {
        const architecture = read(join(KIT, 'docs', 'ui-kit-architecture.md'))
        const heading = /^#{2,4} Email\b.*$/m.exec(architecture)
        expect(heading).not.toBeNull()
        const start = heading?.index ?? 0
        const rest = architecture.slice(start + (heading?.[0].length ?? 0))
        const next = rest.search(/^#{1,4} /m)
        const section = next < 0 ? rest : rest.slice(0, next)
        expect(section).toContain('Mailer.layer')
        expect(section).toMatch(/only `?prod`? sends/i)
        expect(section).toMatch(/owner/i)
        expect(section).toContain('Cloudflare dashboard')
        expect(section).toMatch(/onboard/i)
    })

    it('the README, rules guide and testing guide name Mailer, EmailNotSent and fakeMailer', () => {
        const readme = read(join(KIT, 'README.md'))
        const server = lineStarting(readme, '| `/server` |')
        expect(server).toContain('`Mailer`')
        expect(server).toContain('`EmailNotSent`')
        expect(lineStarting(readme, '| `/test` |')).toContain('`fakeMailer`')
        const rules = read(join(KIT, 'docs', 'ui-kit-rules.md'))
        const data = rules.slice(rules.indexOf('## Data and errors'))
        expect(lineStarting(data, '- **Errors.**')).toContain('`EmailNotSent`')
        const testing = read(join(KIT, 'docs', 'ui-kit-testing.md'))
        expect(lineStarting(testing, '- **Programs:**')).toContain(
            '`fakeMailer`'
        )
    })
})
