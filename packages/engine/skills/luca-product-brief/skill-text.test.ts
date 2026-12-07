import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { lucaSkills } from '../../src/cli/luca-skills'

/**
 * The `/luca-product-brief` skill's text (#846): it reads the repo's docs,
 * interviews the owner on four sections, shows the brief in one exact
 * shape, and writes `docs/product-brief.md` only after a yes, never
 * committing.
 */

const SKILL_FILE = join(import.meta.dir, 'SKILL.md')

const skill = await Bun.file(SKILL_FILE).text()

describe('the luca-product-brief skill', () => {
    test('it is one of Luca skills', async () => {
        const skills = await lucaSkills({
            skills_dir: join(import.meta.dir, '..'),
        })
        expect(skills).toContain('luca-product-brief')
    })

    test('its frontmatter names it, and lists its trigger phrases', () => {
        const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(skill)?.[1] ?? ''
        expect(frontmatter).toContain('name: luca-product-brief\n')
        expect(frontmatter).toContain('argument-hint: "[what changed]"')
        const description = /^description: (.*)$/m.exec(frontmatter)?.[1] ?? ''
        expect(description.length).toBeGreaterThanOrEqual(100)
        for (const phrase of [
            '/luca-product-brief',
            'write the product brief',
            'update the product brief',
            'what must not break',
            'set up the product advocate',
        ]) {
            expect(description).toContain(phrase)
        }
    })

    test('it reads the repo docs first, and updates an existing brief', () => {
        for (const doc of [
            'README.md',
            'AGENTS.md',
            'GLOSSARY.md',
            'docs/adr/',
        ]) {
            expect(skill).toContain(doc)
        }
        expect(skill).toMatch(/this is an update/)
    })

    test('it interviews the owner on the four sections, in order', () => {
        const sections = [
            '**Goals**',
            '**Users**',
            '**Must not break**',
            '**Non-goals**',
        ]
        const at = sections.map((section) => skill.indexOf(section))
        expect(at.every((position) => position >= 0)).toBe(true)
        expect(at).toEqual(at.toSorted((a, b) => a - b))
        expect(skill).toContain('Not decided yet.')
    })

    test('its brief has the exact headings the product advocate cites', () => {
        for (const heading of [
            '# Product brief',
            '## Goals',
            '## Users',
            '## Must not break',
            '## Non-goals',
            '## Sources',
        ]) {
            expect(skill).toContain(heading)
        }
    })

    test('it asks before writing, and never commits', () => {
        expect(skill).toContain('Write this to docs/product-brief.md?')
        expect(skill).toMatch(/After a yes, write `docs\/product-brief\.md`/)
        expect(skill).toMatch(/Never commit/)
    })

    test('the product advocate cites the sections the brief has', async () => {
        const advocate = await Bun.file(
            join(
                import.meta.dir,
                '..',
                '..',
                'agents',
                'luca-product-advocate.md'
            )
        ).text()
        expect(advocate).toContain('docs/product-brief.md')
        expect(advocate).toContain('"Must not break"')
        expect(advocate).toContain('"Users"')
    })
})
