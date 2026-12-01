import { describe, expect, test } from 'bun:test'

import { parseCiTriageArgs } from './ci-triage-command'
import type { CiTriageArgs } from './ci-triage-command'

/** `luca ci-triage`'s arguments (#814). */

const DEFAULTS: Omit<CiTriageArgs, 'repo' | 'pr'> = {
    run_id: null,
    cutoff: 0.74,
    clef_model: '@cf/cloudflare/clef',
    json: false,
}

describe("luca ci-triage's arguments", () => {
    test('a PR URL, with or without a trailing path, gets full Clef and the 0.74 cutoff', () => {
        expect(
            parseCiTriageArgs({
                argv: ['https://github.com/me/repo/pull/12'],
            })
        ).toEqual({ repo: 'me/repo', pr: 12, ...DEFAULTS })
        expect(
            parseCiTriageArgs({
                argv: ['https://github.com/me/repo/pull/12/checks'],
            })
        ).toEqual({ repo: 'me/repo', pr: 12, ...DEFAULTS })
    })

    test('owner/repo#N with --run, --cutoff, --clef-model and --json, spaced or with =', () => {
        expect(
            parseCiTriageArgs({
                argv: [
                    'me/repo#7',
                    '--run',
                    '345',
                    '--cutoff',
                    '0.8',
                    '--clef-model',
                    '@cf/cloudflare/clef-flash',
                    '--json',
                ],
            })
        ).toEqual({
            repo: 'me/repo',
            pr: 7,
            run_id: 345,
            cutoff: 0.8,
            clef_model: '@cf/cloudflare/clef-flash',
            json: true,
        })
        expect(
            parseCiTriageArgs({
                argv: ['--run=345', '--cutoff=0.5', 'me/repo#7'],
            })
        ).toEqual({
            repo: 'me/repo',
            pr: 7,
            ...DEFAULTS,
            run_id: 345,
            cutoff: 0.5,
        })
    })

    test('no PR, two PRs, a bare number, a bad or repeated flag, or an unknown flag are refused', () => {
        for (const argv of [
            [],
            ['12'],
            ['me/repo#1', 'me/repo#2'],
            ['me/repo#1', '--run'],
            ['me/repo#1', '--run', 'abc'],
            ['me/repo#1', '--run', '1', '--run', '2'],
            ['me/repo#1', '--cutoff', '0'],
            ['me/repo#1', '--cutoff', '1.5'],
            ['me/repo#1', '--cutoff', 'high'],
            ['me/repo#1', '--cutoff', '0.6', '--cutoff', '0.7'],
            ['me/repo#1', '--clef-model', '@cf/openai/gpt-oss-120b'],
            ['me/repo#1', '--fix'],
            ['https://github.com/me/repo/issues/12'],
        ]) {
            expect(parseCiTriageArgs({ argv })).toBeNull()
        }
    })
})
