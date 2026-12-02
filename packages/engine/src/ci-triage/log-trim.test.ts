import { describe, expect, test } from 'bun:test'

import { trimLog } from './log-trim'

/** One line in the `gh run view --log-failed` shape. */
const ghLine = (text: string): string =>
    `Check\tRun the checks\t2026-11-27T16:11:13.9368705Z ${text}`

const ghLog = (lines: string[]): string => lines.map(ghLine).join('\n')

describe('trimLog', () => {
    test('drops (pass) lines and ANSI codes', () => {
        const lines = [
            '\u001b[36;1mbun test\u001b[0m',
            '^[[36;1mecho "as gh prints it"^[[0m',
            ...Array.from(
                { length: 500 },
                (_, i) => `(pass) suite > case ${i} [0.10ms]`
            ),
            '(fail) foo > bar [1.00ms]',
        ]
        const out = trimLog({ log: ghLog(lines) })
        expect(out).toContain('(fail) foo > bar')
        expect(out).not.toContain('(pass)')
        expect(out).not.toContain('\u001b[')
        expect(out).not.toContain('^[[')
        expect(out).not.toContain('2026-11-27T16:11:13')
    })

    test('keeps the expect diff around a failure', () => {
        const lines = [
            ...Array.from({ length: 50 }, (_, i) => `(pass) other > case ${i}`),
            '745 |         expect(first).toMatchObject({',
            'error: expect(received).toMatchObject(expected)',
            '',
            '  {',
            '-   "inserted": 3,',
            '+   "inserted": 0,',
            '  }',
            '(fail) refreshSetTrending > backfill [0.58ms]',
        ]
        const out = trimLog({ log: ghLog(lines) })
        expect(out).toContain('-   "inserted": 3,')
        expect(out).toContain('+   "inserted": 0,')
    })

    test('keeps a lint error with no test output', () => {
        const lines = [
            '$ bun run lint',
            ...Array.from({ length: 40 }, (_, i) => `checking file ${i}`),
            'These files are over the limit of 5,000 tokens:',
            '',
            '  packages/engine/docs/modules-other.md: 5,008 tokens (limit 5,000)',
            '',
            'Split each one before you commit. How:',
            'error: script "lint" exited with code 1',
        ]
        const out = trimLog({ log: ghLog(lines) })
        expect(out).toContain('modules-other.md: 5,008 tokens (limit 5,000)')
        expect(out).toContain('exited with code 1')
    })

    test('keeps a shell ::error:: line', () => {
        const lines = [
            '##[group]Run bun --version',
            ...Array.from({ length: 40 }, (_, i) => `setup line ${i}`),
            '##[endgroup]',
            '##[error]Bun is 1.3.14 on this runner, but .bun-version wants 1.4.3.',
        ]
        const out = trimLog({ log: ghLog(lines) })
        expect(out).toContain(
            '##[error]Bun is 1.3.14 on this runner, but .bun-version wants 1.4.3.'
        )
        expect(out).not.toContain('##[group]')
    })

    test('caps the size', () => {
        const lines = Array.from(
            { length: 50_000 },
            (_, i) => `error: distinct failure number ${i} in module ${i % 97}`
        )
        const out = trimLog({ log: ghLog(lines) })
        expect(out.length).toBeLessThanOrEqual(12_000)
        expect(out).toContain('distinct failure number 49999')
    })
})
