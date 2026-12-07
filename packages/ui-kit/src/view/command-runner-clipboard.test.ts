import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

describe('clipboard and focus Commands: public surface', () => {
    it('/logic exports writeClipboard and focus', async () => {
        const logic: Record<string, unknown> = await import('../logic/index.ts')
        expect(typeof logic.writeClipboard).toBe('function')
        expect(typeof logic.focus).toBe('function')
    })

    it('kit controls and Heading take a focusId rendered as data-focus-id', async () => {
        const dir = join(import.meta.dir, '..', 'ui', 'components')
        const controls = await Bun.file(join(dir, 'controls.tsx')).text()
        const text = await Bun.file(join(dir, 'text.tsx')).text()
        const bodyOf = (source: string, name: string) => {
            const after = source.split(`export function ${name}(`)[1] ?? ''
            return after.split(/\nexport function /)[0] ?? ''
        }
        // [part, source, the focusable element the attribute must sit on]
        const parts: Array<[string, string, string[]]> = [
            ['Button', controls, ['button']],
            ['TextArea', controls, ['textarea']],
            ['TextInput', controls, ['input']],
            ['SubmitButton', controls, ['button']],
            ['Heading', text, ['h1', 'h2', 'h3']],
        ]
        for (const [name, source, tags] of parts) {
            const body = bodyOf(source, name)
            expect(body).toContain('readonly focusId?: string')
            // One attribute per focusable element, each on its own tag.
            const attr = 'data-focus-id={props.focusId}'
            const uses = body.split(attr).length - 1
            expect(uses).toBe(tags.length)
            for (const tag of tags) {
                const open = new RegExp(`<${tag}\\s[^>]*?data-focus-id=`, 's')
                expect(body).toMatch(open)
            }
        }
        const heading = bodyOf(text, 'Heading')
        for (const tag of ['h1', 'h2', 'h3']) {
            const open = new RegExp(
                `<${tag}\\s[^>]*?data-focus-id=\\{props\\.focusId\\}[^>]*?tabindex=`,
                's'
            )
            expect(heading).toMatch(open)
        }
    })
})

describe('clipboard and focus Commands (Solid client build)', () => {
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(
                import.meta.dir,
                '..',
                '..',
                'testing',
                'clipboard-focus.probe.ts'
            ),
        ],
        {
            cwd: join(import.meta.dir, '..', '..'),
            stdout: 'pipe',
            stderr: 'pipe',
        }
    )
    const out = JSON.parse(new TextDecoder().decode(proc.stdout) || '{}') as {
        written: string[]
        clips: Array<{
            _tag: string
            error?: { _tag: string }
        }>
        focused: string[]
        warnings: string[]
    }

    it('writeClipboard delivers Ok on success and a tagged Err when the browser refuses', () => {
        expect(proc.exitCode).toBe(0)
        expect(out.written).toEqual(['hello'])
        expect(out.clips).toHaveLength(2)
        expect(out.clips[0]!._tag).toBe('Ok')
        expect(out.clips[1]!._tag).toBe('Err')
        expect(typeof out.clips[1]!.error?._tag).toBe('string')
    })

    it('focus({ id }) moves focus to the part with that focusId', () => {
        expect(out.focused).toContain('name-field')
    })

    it('focus({ id }) finds a part the same update reveals', () => {
        expect(out.focused).toEqual(['name-field', 'late-field'])
        expect(out.warnings.some((w) => w.includes('late-field'))).toBe(false)
    })

    it('focus({ id }) with no matching part does nothing and warns with the id', () => {
        expect(out.focused).not.toContain('missing-part')
        expect(out.warnings.some((w) => w.includes('missing-part'))).toBe(true)
    })
})
