import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

import {
    ADVOCATE_TARGET,
    describeAdvocateInstall,
    installAdvocate,
    shippedAdvocate,
} from './advocate.ts'
import { main } from './cli.ts'

/**
 * `ui-kit advocate install`: the UI kit advocate the package ships, and its
 * copy into an app's `.claude/agents/`, which never overwrites a different
 * file without `--force`.
 */

let appDir = ''

beforeEach(() => {
    appDir = mkdtempSync(join(tmpdir(), 'ui-kit-advocate-'))
})

afterEach(() => {
    rmSync(appDir, { recursive: true, force: true })
})

const shipped = () => readFileSync(shippedAdvocate(), 'utf8')

const frontmatter = (text: string) =>
    /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? ''

describe('the shipped UI kit advocate', () => {
    it('is a read-only Claude Code subagent named ui-kit-advocate', () => {
        const head = frontmatter(shipped())
        expect(head).toContain('name: ui-kit-advocate\n')
        expect(head).toMatch(/^description: .{100,}$/m)
        expect(head).toContain('tools: Read, Grep, Glob')
        expect(head).not.toMatch(/Edit|Write|Bash/)
    })

    it('reads the kit README and guides fresh from the installed kit, and reviews plans only', () => {
        const text = shipped()
        expect(text).toContain('node_modules/@alecsibilia/ui-kit/')
        expect(text).toContain('docs/ui-kit-*.md')
        expect(text).toContain('`README.md`')
        expect(text).toContain('ui-kit-rules.md')
        expect(text).toMatch(/plans only, never code/)
    })

    it('reports blockers first, then questions, each with what to do instead', () => {
        const text = shipped()
        expect(text.indexOf('### Blockers')).toBeLessThan(
            text.indexOf('### Questions')
        )
        expect(text).toContain('**Instead:**')
        expect(text).toContain('No blockers.')
        expect(text).toContain('No questions.')
    })

    it('flags a new part, prop or variant asked for only to change a look', () => {
        expect(shipped()).toContain(
            'a new part, prop or variant only to change a look'
        )
    })

    it('redirects a kit part only one app would use to an app component', () => {
        expect(shipped()).toContain(
            "a new kit part that only one app would use, where the owner's decisions say that markup is an app component in that app"
        )
    })

    it('rests that on the owner decision of 2026-12-10 in ui-kit-rules.md', () => {
        const rules = readFileSync(
            join(dirname(shippedAdvocate()), '..', 'docs', 'ui-kit-rules.md'),
            'utf8'
        )
        const entry =
            rules.split('\n').find((line) => line.includes('(2026-12-10)')) ??
            ''
        expect(entry).toContain('more than one app would plausibly use')
        expect(entry).toContain('`.component.css`')
        expect(entry).toContain('"would other apps want this?"')
        expect(entry).toContain('Yes: a kit part. No: an app component.')
    })

    it('names every guide it reads by a file the package ships', () => {
        const docs = join(dirname(shippedAdvocate()), '..', 'docs')
        const guides = readdirSync(docs).filter((f) =>
            /^ui-kit-.*\.md$/.test(f)
        )
        expect(guides).toContain('ui-kit-rules.md')
        expect(guides).toContain('ui-kit-architecture.md')
    })
})

describe('installAdvocate', () => {
    it('copies the advocate into .claude/agents/', () => {
        const install = installAdvocate({
            appDir,
            source: shippedAdvocate(),
            force: false,
        })
        expect(install).toEqual({
            status: 'installed',
            target: '.claude/agents/ui-kit-advocate.md',
        })
        expect(readFileSync(join(appDir, ADVOCATE_TARGET), 'utf8')).toBe(
            shipped()
        )
        expect(describeAdvocateInstall({ install })).toContain(
            'Installed the UI kit advocate in .claude/agents/ui-kit-advocate.md'
        )
    })

    it('leaves the same file as is', () => {
        installAdvocate({ appDir, source: shippedAdvocate(), force: false })
        const install = installAdvocate({
            appDir,
            source: shippedAdvocate(),
            force: false,
        })
        expect(install.status).toBe('up-to-date')
        expect(describeAdvocateInstall({ install })).toContain(
            'is already this kit version'
        )
    })

    it('refuses to overwrite a different file without force, and replaces it with force', () => {
        const target = join(appDir, ADVOCATE_TARGET)
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, 'my own edits\n')
        const refused = installAdvocate({
            appDir,
            source: shippedAdvocate(),
            force: false,
        })
        expect(refused.status).toBe('refused')
        expect(readFileSync(target, 'utf8')).toBe('my own edits\n')
        expect(describeAdvocateInstall({ install: refused })).toContain(
            'ui-kit advocate install --force'
        )
        const replaced = installAdvocate({
            appDir,
            source: shippedAdvocate(),
            force: true,
        })
        expect(replaced.status).toBe('replaced')
        expect(readFileSync(target, 'utf8')).toBe(shipped())
    })
})

describe('ui-kit advocate', () => {
    it('prints its usage and fails without `install`, or with an unknown flag', async () => {
        expect(await main(['advocate'])).toBe(1)
        expect(await main(['advocate', 'install', '--yes'])).toBe(1)
        expect(existsSync(join(appDir, ADVOCATE_TARGET))).toBe(false)
    })
})
