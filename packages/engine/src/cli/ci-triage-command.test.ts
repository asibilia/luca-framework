import { describe, expect, test } from 'bun:test'

import { parseCiTriageArgs } from './ci-triage-command'

/** `luca ci-triage`'s arguments (#814). */

describe("luca ci-triage's arguments", () => {
    test('a PR URL, with or without a trailing path', () => {
        expect(
            parseCiTriageArgs({
                argv: ['https://github.com/me/repo/pull/12'],
            })
        ).toEqual({ repo: 'me/repo', pr: 12, run_id: null, json: false })
        expect(
            parseCiTriageArgs({
                argv: ['https://github.com/me/repo/pull/12/checks'],
            })
        ).toEqual({ repo: 'me/repo', pr: 12, run_id: null, json: false })
    })

    test('owner/repo#N with --run and --json, spaced or as --run=', () => {
        expect(
            parseCiTriageArgs({ argv: ['me/repo#7', '--run', '345', '--json'] })
        ).toEqual({ repo: 'me/repo', pr: 7, run_id: 345, json: true })
        expect(parseCiTriageArgs({ argv: ['--run=345', 'me/repo#7'] })).toEqual(
            { repo: 'me/repo', pr: 7, run_id: 345, json: false }
        )
    })

    test('no PR, two PRs, a bare number, a bad --run or an unknown flag are refused', () => {
        for (const argv of [
            [],
            ['12'],
            ['me/repo#1', 'me/repo#2'],
            ['me/repo#1', '--run'],
            ['me/repo#1', '--run', 'abc'],
            ['me/repo#1', '--run', '1', '--run', '2'],
            ['me/repo#1', '--fix'],
            ['https://github.com/me/repo/issues/12'],
        ]) {
            expect(parseCiTriageArgs({ argv })).toBeNull()
        }
    })
})
