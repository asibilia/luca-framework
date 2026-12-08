import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

/** How an app sets its custom domain, in the rules guide, README and architecture guide. */
const KIT = join(import.meta.dir, '..')
const read = (path: string) => readFileSync(path, 'utf8')

describe('custom domains in the docs', () => {
    it('the rules guide no longer says the custom domain is not wired yet', () => {
        const rules = read(join(KIT, 'docs', 'ui-kit-rules.md'))
        expect(rules).not.toContain("Not wired yet: prod's custom domain")
    })

    it('the rules guide has a paragraph on setting domain on uiKitWorker', () => {
        const rules = read(join(KIT, 'docs', 'ui-kit-rules.md'))
        const marker = 'domain: { name, aliases, redirects }'
        const paragraph = rules
            .split('\n\n')
            .find((block) => block.includes(marker))
        expect(paragraph).toBeDefined()
        const text = paragraph ?? ''
        expect(text).toContain('uiKitWorker')
        expect(text).toContain('workersDev')
        expect(text).toContain('uiKitApp')
        expect(text).toMatch(/PR previews only/i)
        expect(text).toMatch(/redirects[^.]*301/)
        expect(text).toMatch(/before the Worker runs/i)
        expect(text).toContain('site.ts')
        expect(text).toContain('`https://`')
        expect(text).toContain('`domain.name`')
    })

    it('README step 8 calls uiKitWorker with the object-form domain', () => {
        const readme = read(join(KIT, 'README.md'))
        const step = readme.slice(readme.indexOf('**8. Vite and Alchemy.**'))
        const end = step.indexOf('**9.')
        const section = step.slice(0, end)
        expect(section).toContain('uiKitWorker(')
        const domain =
            "domain: { name: 'example.com', aliases: ['www.example.com'], redirects: ['old.example.com'] }"
        expect(section).toContain(domain)
    })

    it('the architecture guide drops the Prod origin open question', () => {
        const architecture = read(join(KIT, 'docs', 'ui-kit-architecture.md'))
        expect(architecture).not.toContain('**Prod origin**')
        const placeholder = 'holds a placeholder until the custom domain exists'
        expect(architecture).not.toContain(placeholder)
    })
})
