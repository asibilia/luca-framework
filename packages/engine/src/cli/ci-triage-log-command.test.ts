import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Mock } from 'bun:test'
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'

import {
    ciTriageOutcomeCommand,
    ciTriageReportCommand,
    parseOutcomeArgs,
    parseReportArgs,
} from './ci-triage-log-command'

import { appendTriageLog, readTriageLog } from '../ci-triage/triage-log'
import { outcomeLine, triageLine } from '../ci-triage/triage-log-test-helpers'

/** `luca ci-triage outcome` and `luca ci-triage report` (#814). */

describe("luca ci-triage outcome's arguments", () => {
    test('a run id and an outcome, with --repo and --note spaced or with =', () => {
        expect(parseOutcomeArgs({ argv: ['345', 'fixed'] })).toEqual({
            run_id: 345,
            outcome: 'fixed',
            repo: null,
            note: null,
        })
        expect(
            parseOutcomeArgs({
                argv: [
                    '--repo=me/repo',
                    '345',
                    'rerun-passed',
                    '--note',
                    'flaky clock',
                ],
            })
        ).toEqual({
            run_id: 345,
            outcome: 'rerun-passed',
            repo: 'me/repo',
            note: 'flaky clock',
        })
    })

    test('missing or extra positionals, a bad outcome, run id, repo or note, or an unknown flag are refused', () => {
        for (const argv of [
            [],
            ['345'],
            ['345', 'fixed', 'extra'],
            ['345', 'green'],
            ['abc', 'fixed'],
            ['0', 'fixed'],
            ['345', 'fixed', '--repo', 'nope'],
            ['345', 'fixed', '--repo', 'a/b', '--repo', 'a/b'],
            ['345', 'fixed', '--note'],
            ['345', 'fixed', '--note', ' '],
            ['345', 'fixed', '--json'],
        ]) {
            expect(parseOutcomeArgs({ argv })).toBeNull()
        }
    })
})

describe("luca ci-triage report's arguments", () => {
    test('--json and --no-detect, in any order', () => {
        expect(parseReportArgs({ argv: [] })).toEqual({
            json: false,
            detect: true,
        })
        expect(parseReportArgs({ argv: ['--no-detect', '--json'] })).toEqual({
            json: true,
            detect: false,
        })
    })

    test('an unknown or repeated flag is refused', () => {
        expect(parseReportArgs({ argv: ['--all'] })).toBeNull()
        expect(parseReportArgs({ argv: ['--json', '--json'] })).toBeNull()
    })
})

describe('the log commands', () => {
    let dir = ''
    let log_path = ''
    let out: Mock<typeof console.log>
    let err: Mock<typeof console.error>
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'ci-triage-log-cmd-'))
        log_path = join(dir, 'log.jsonl')
        out = spyOn(console, 'log').mockImplementation(() => {})
        err = spyOn(console, 'error').mockImplementation(() => {})
    })
    afterEach(() => {
        out.mockRestore()
        err.mockRestore()
        rmSync(dir, { recursive: true, force: true })
    })

    test('outcome finds the repo from the log and appends a manual outcome', async () => {
        appendTriageLog({ path: log_path, entry: triageLine() })

        const code = await ciTriageOutcomeCommand({
            argv: ['345', 'rerun-failed', '--note', 'same test'],
            deps: { log_path, now: () => 'NOW' },
        })

        expect(code).toBe(0)
        expect(readTriageLog({ path: log_path }).entries.at(-1)).toEqual(
            outcomeLine({
                timestamp: 'NOW',
                outcome: 'rerun-failed',
                source: 'manual',
                note: 'same test',
            })
        )
    })

    test('outcome for a run not in the log needs --repo: exit 1 without, 0 with', async () => {
        expect(
            await ciTriageOutcomeCommand({
                argv: ['999', 'fixed'],
                deps: { log_path },
            })
        ).toBe(1)
        expect(String(err.mock.calls[0]?.[0])).toContain('--repo')
        expect(
            await ciTriageOutcomeCommand({
                argv: ['999', 'fixed', '--repo', 'me/other'],
                deps: { log_path },
            })
        ).toBe(0)
        expect(readTriageLog({ path: log_path }).entries).toHaveLength(1)
    })

    test('bad arguments print the usage and exit 2', async () => {
        expect(
            await ciTriageOutcomeCommand({ argv: ['x'], deps: { log_path } })
        ).toBe(2)
        expect(
            await ciTriageReportCommand({
                argv: ['--bad'],
                deps: { log_path },
            })
        ).toBe(2)
        expect(String(err.mock.calls[1]?.[0])).toContain(
            'luca ci-triage report'
        )
    })

    test('report --json --no-detect prints only JSON, and never calls gh', async () => {
        appendTriageLog({ path: log_path, entry: triageLine() })
        appendTriageLog({ path: log_path, entry: outcomeLine() })
        const gh = async () => {
            throw new Error('gh must not run')
        }

        const code = await ciTriageReportCommand({
            argv: ['--json', '--no-detect'],
            deps: { log_path, gh },
        })

        expect(code).toBe(0)
        expect(out.mock.calls).toHaveLength(1)
        const printed = JSON.parse(String(out.mock.calls[0]?.[0]))
        expect(printed.log_path).toBe(log_path)
        expect(printed.detected).toBeNull()
        expect(printed.totals.scored).toBe(1)
        expect(printed.suggested.reliable).toBe(false)
    })

    test('report detects first, notes it on stderr, and prints the text report', async () => {
        appendTriageLog({ path: log_path, entry: triageLine() })
        const gh = async (args: string[]) =>
            args.join(' ').includes('actions/runs/345')
                ? JSON.stringify({
                      run_attempt: 2,
                      status: 'completed',
                      conclusion: 'failure',
                      head_sha: triageLine().head_sha,
                      workflow_id: 7,
                  })
                : 'gh failed'

        const code = await ciTriageReportCommand({
            argv: [],
            deps: { log_path, gh },
        })

        expect(code).toBe(0)
        expect(String(err.mock.calls[0]?.[0])).toContain('found 1 outcome')
        const text = String(out.mock.calls[0]?.[0])
        expect(text).toContain('Scored: 1.')
        expect(text).toContain('0.90–1.00: 1 scored, 1 right, 0 wrong')
        expect(text).toContain('not reliable yet')
    })
})
