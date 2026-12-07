import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { checkLucaSkills } from './computer-checks'
import {
    agentDrift,
    claudeAgentsDir,
    installLucaAgents,
    lucaAgents,
    lucaAgentsDir,
} from './luca-agents'
import { installLucaSkills } from './luca-skills'

/**
 * Luca's own subagents (#846): the product advocate ships in the engine's
 * `agents/` folder, beside `skills/`, and is copied to `~/.claude/agents`
 * with Luca's skills, over Luca's own earlier copy.
 */

const ENGINE_DIR = join(import.meta.dir, '..', '..')
const SHIPPED_AGENTS = join(ENGINE_DIR, 'agents')
const ADVOCATE = join(SHIPPED_AGENTS, 'luca-product-advocate.md')

let work = ''
let home = ''
let skills_dir = ''
let agents_dir = ''

beforeEach(async () => {
    work = await mkdtemp(join(tmpdir(), 'luca-agents-'))
    home = join(work, 'home')
    skills_dir = join(work, 'luca', 'skills')
    agents_dir = join(work, 'luca', 'agents')
    await Bun.write(join(skills_dir, 'luca-retro', 'SKILL.md'), 'retro\n')
    await Bun.write(join(agents_dir, 'luca-product-advocate.md'), 'v1\n')
})

afterEach(async () => {
    await rm(work, { recursive: true, force: true })
})

describe('the shipped product advocate', () => {
    test('it is in the engine agents folder, beside skills', async () => {
        expect(lucaAgentsDir({ skills_dir: join(ENGINE_DIR, 'skills') })).toBe(
            SHIPPED_AGENTS
        )
        expect(await lucaAgents({ agents_dir: SHIPPED_AGENTS })).toContain(
            'luca-product-advocate'
        )
    })

    test('it is a read-only subagent whose only source is docs/product-brief.md', async () => {
        const text = await Bun.file(ADVOCATE).text()
        const head = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? ''
        expect(head).toContain('name: luca-product-advocate\n')
        expect(head).toMatch(/^description: .{100,}$/m)
        expect(head).toContain('tools: Read, Grep, Glob')
        expect(head).not.toMatch(/Edit|Write|Bash/)
        expect(text).toContain('docs/product-brief.md')
        expect(text).toContain('/luca-product-brief')
        expect(text).toMatch(/plans only, never code/)
    })

    test('it reports blockers first, then questions, each with what to do instead', async () => {
        const text = await Bun.file(ADVOCATE).text()
        expect(text.indexOf('### Blockers')).toBeLessThan(
            text.indexOf('### Questions')
        )
        expect(text).toContain('**Instead:**')
        expect(text).toContain('No blockers.')
        expect(text).toContain('No questions.')
    })
})

describe('agentDrift and installLucaAgents', () => {
    test('a missing agent is installed, then matches', async () => {
        expect(await agentDrift({ home, agents_dir })).toEqual([
            { agent: 'luca-product-advocate', state: 'missing' },
        ])
        expect(await installLucaAgents({ home, agents_dir })).toEqual([
            'luca-product-advocate',
        ])
        expect(
            await Bun.file(
                join(claudeAgentsDir({ home }), 'luca-product-advocate.md')
            ).text()
        ).toBe('v1\n')
        expect(await agentDrift({ home, agents_dir })).toEqual([
            { agent: 'luca-product-advocate', state: 'ok' },
        ])
        expect(await installLucaAgents({ home, agents_dir })).toEqual([])
    })

    test('a changed copy is found, and written over', async () => {
        await installLucaAgents({ home, agents_dir })
        await Bun.write(join(agents_dir, 'luca-product-advocate.md'), 'v2\n')
        expect(await agentDrift({ home, agents_dir })).toEqual([
            { agent: 'luca-product-advocate', state: 'changed' },
        ])
        await installLucaAgents({ home, agents_dir })
        expect(
            await Bun.file(
                join(claudeAgentsDir({ home }), 'luca-product-advocate.md')
            ).text()
        ).toBe('v2\n')
    })

    test('no agents folder means no agents', async () => {
        expect(
            await agentDrift({ home, agents_dir: join(work, 'nowhere') })
        ).toEqual([])
    })
})

describe("luca doctor's luca_skills check", () => {
    test('a missing or changed Luca agent is a problem; the shipped copy is OK', async () => {
        await installLucaSkills({
            home,
            skills_dir,
            prefix: '[luca doctor]',
            log: () => {},
        })
        const installed = join(
            claudeAgentsDir({ home }),
            'luca-product-advocate.md'
        )
        expect(
            await checkLucaSkills({ home, skills_dir, luca_version: '14.0.0' })
        ).toMatchObject({ status: 'ok' })

        await rm(installed)
        const missing = await checkLucaSkills({
            home,
            skills_dir,
            luca_version: '14.0.0',
        })
        expect(missing.status).toBe('problem')
        expect(missing.detail).toContain(
            "luca-product-advocate isn't installed"
        )
        expect(missing.fix).toContain('luca doctor --fix')

        await Bun.write(installed, 'old\n')
        const changed = await checkLucaSkills({
            home,
            skills_dir,
            luca_version: '14.0.0',
        })
        expect(changed.detail).toContain(
            "luca-product-advocate isn't the one Luca 14.0.0 ships"
        )
    })
})

describe('installLucaSkills', () => {
    test('it installs Luca agents with its skills, and says so', async () => {
        const logs: string[] = []
        const end = await installLucaSkills({
            home,
            skills_dir,
            prefix: '[luca init]',
            log: (line) => logs.push(line),
        })
        expect(end.ok).toBe(true)
        expect(logs).toContain(
            `[luca init] Luca's agents: installed luca-product-advocate in ${claudeAgentsDir({ home })}`
        )
        expect(
            await Bun.file(
                join(claudeAgentsDir({ home }), 'luca-product-advocate.md')
            ).exists()
        ).toBe(true)
    })
})
