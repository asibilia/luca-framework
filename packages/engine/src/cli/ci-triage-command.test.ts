import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { Mock } from 'bun:test'
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'

import {
    ciTriageCommand,
    findRedRun,
    parseCiTriageArgs,
} from './ci-triage-command'
import type { CiTriageArgs, CiTriageDeps, GhCall } from './ci-triage-command'

import { readTriageLog } from '../ci-triage/triage-log'
import { SHA, triageLine } from '../ci-triage/triage-log-test-helpers'
import type { CiTriageResult } from '../ci-triage/triage-schemas'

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

describe('luca ci-triage logs each triage that ran', () => {
    let dir = ''
    let log_path = ''
    let out: Mock<typeof console.log>
    let err: Mock<typeof console.error>
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'ci-triage-cmd-'))
        log_path = join(dir, 'log.jsonl')
        out = spyOn(console, 'log').mockImplementation(() => {})
        err = spyOn(console, 'error').mockImplementation(() => {})
    })
    afterEach(() => {
        out.mockRestore()
        err.mockRestore()
        rmSync(dir, { recursive: true, force: true })
    })

    const answered: CiTriageResult = {
        ms: 1000,
        llm_calls: 1,
        model_calls: {},
        input_tokens: 1,
        output_tokens: 1,
        cost_usd: 0.002,
        error: null,
        answer: {
            decision: 'fix',
            decided_by: 'clef',
            confidence: 0.9,
            p_rerun: 0.1,
            p_fix: 0.9,
            hint: { kind: 'code', p: 0.8 },
            probabilities: { rerun: 0.1, fix_code: 0.72, fix_setup: 0.18 },
            cutoff: 0.74,
            clef_model: '@cf/cloudflare/clef',
            cause: 'a test broke',
            evidence: ['line 1'],
        },
    }

    /** Fakes for everything outside the command, writing to the temp log. */
    const fakes = (
        result: CiTriageResult,
        over: Partial<CiTriageDeps> = {}
    ): Partial<CiTriageDeps> => ({
        loadCredentials: async () => ({
            ok: true,
            account_id: 'acct',
            api_token: 'token',
            file: 'env',
        }),
        findRedRun: async () => ({
            run: { run_id: 345, sha: SHA, attempt: 1, event: 'pull_request' },
            note: '',
        }),
        runTriage: async () => result,
        log_path,
        now: () => '2026-12-01T10:00:00.000Z',
        ...over,
    })

    test('an answered triage appends one triage entry', async () => {
        const code = await ciTriageCommand({
            argv: ['me/repo#12'],
            deps: fakes(answered),
        })

        expect(code).toBe(0)
        expect(readTriageLog({ path: log_path })).toEqual({
            entries: [triageLine()],
            skipped: 0,
        })
        expect(err).not.toHaveBeenCalled()
    })

    test('a failed triage is logged too, with its error, and exits 1', async () => {
        const code = await ciTriageCommand({
            argv: ['me/repo#12'],
            deps: fakes({ ...answered, answer: null, error: 'Clef: down' }),
        })

        expect(code).toBe(1)
        expect(readTriageLog({ path: log_path }).entries).toEqual([
            triageLine({
                decision: null,
                confidence: null,
                p_rerun: null,
                p_fix: null,
                hint: null,
                decided_by: null,
                error: 'Clef: down',
            }),
        ])
    })

    test('a failed log write leaves the exit code and the --json stdout alone, with one warning', async () => {
        for (const appendLog of [
            () => ({ ok: false as const, error: 'disk full' }),
            () => {
                throw new Error('boom')
            },
        ]) {
            out.mockClear()
            err.mockClear()
            const code = await ciTriageCommand({
                argv: ['me/repo#12', '--json'],
                deps: fakes(answered, { appendLog }),
            })

            expect(code).toBe(0)
            expect(out.mock.calls).toHaveLength(1)
            expect(JSON.parse(String(out.mock.calls[0]?.[0])).decision).toBe(
                'fix'
            )
            expect(err.mock.calls).toHaveLength(1)
            expect(String(err.mock.calls[0]?.[0])).toContain(
                'could not write the CI triage log'
            )
        }
    })

    test('no red run: nothing is logged', async () => {
        const code = await ciTriageCommand({
            argv: ['me/repo#12'],
            deps: fakes(answered, {
                findRedRun: async () => ({
                    run: null,
                    note: 'CI is not red on me/repo#12.',
                }),
            }),
        })

        expect(code).toBe(0)
        expect(readTriageLog({ path: log_path }).entries).toEqual([])
    })
})

/** `--run` must belong to the PR it's given with (#814). */
describe("luca ci-triage's --run check", () => {
    const HEAD = 'b'.repeat(40)
    const OTHER = 'c'.repeat(40)

    /** A fake `gh`: the PR's head on `fix-branch`, and run 345 as given. */
    const fakeGh =
        ({ sha, branch }: { sha: string; branch: string }): GhCall =>
        async (args) =>
            args[0] === 'pr'
                ? `${HEAD}\tfix-branch\n`
                : `345\t${sha}\t1\tpull_request\tfailure\t2026-12-01T10:00:00Z\t${branch}\n`

    test('a run on the PR head commit is triaged', async () => {
        const found = await findRedRun({
            repo: 'me/repo',
            pr: 12,
            run_id: 345,
            run_gh: fakeGh({ sha: HEAD, branch: 'fix-branch' }),
        })
        expect(found).toEqual({
            run: { run_id: 345, sha: HEAD, attempt: 1, event: 'pull_request' },
            note: '',
        })
    })

    test("a run on an older commit of the PR's branch is triaged", async () => {
        const found = await findRedRun({
            repo: 'me/repo',
            pr: 12,
            run_id: 345,
            run_gh: fakeGh({ sha: OTHER, branch: 'fix-branch' }),
        })
        expect(found.run?.sha).toBe(OTHER)
    })

    test('a run from another commit and branch is refused with a clear note', async () => {
        const found = await findRedRun({
            repo: 'me/repo',
            pr: 12,
            run_id: 345,
            run_gh: fakeGh({ sha: OTHER, branch: 'main' }),
        })
        expect(found).toEqual({
            run: null,
            note: "Run 345 is not on me/repo#12: it ran cccccccc on main, the PR's head is bbbbbbbb on fix-branch.",
        })
    })

    test('the command exits 1 on a run that is not on the PR', async () => {
        const out = spyOn(console, 'log').mockImplementation(() => {})
        try {
            const code = await ciTriageCommand({
                argv: ['me/repo#12', '--run', '345'],
                deps: {
                    loadCredentials: async () => ({
                        ok: true,
                        account_id: 'acct',
                        api_token: 'token',
                        file: 'env',
                    }),
                    findRedRun: (args) =>
                        findRedRun({
                            ...args,
                            run_gh: fakeGh({ sha: OTHER, branch: 'main' }),
                        }),
                },
            })
            expect(code).toBe(1)
            expect(String(out.mock.calls[0]?.[0])).toContain(
                'Run 345 is not on me/repo#12'
            )
        } finally {
            out.mockRestore()
        }
    })
})
