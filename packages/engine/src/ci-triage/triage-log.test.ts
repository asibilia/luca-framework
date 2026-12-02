import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import {
    appendTriageLog,
    defaultTriageLogPath,
    latestTriages,
    parseTriageLog,
    readTriageLog,
    resolveOutcomes,
    triageEntry,
} from './triage-log'
import { outcomeLine, SHA, triageLine } from './triage-log-test-helpers'
import type { CiTriageResult, TriageTarget } from './triage-schemas'

/** The CI triage log: its path, its lines, and reading it back (#814). */

describe('defaultTriageLogPath', () => {
    test('sits beside the run journals, under the home folder', () => {
        expect(defaultTriageLogPath({ env: {}, home_dir: '/Users/me' })).toBe(
            '/Users/me/.local/state/luca/ci-triage/log.jsonl'
        )
    })

    test('LUCA_CI_TRIAGE_LOG overrides it; an empty one does not', () => {
        expect(
            defaultTriageLogPath({
                env: { LUCA_CI_TRIAGE_LOG: '/tmp/x/log.jsonl' },
                home_dir: '/Users/me',
            })
        ).toBe('/tmp/x/log.jsonl')
        expect(
            defaultTriageLogPath({
                env: { LUCA_CI_TRIAGE_LOG: ' ' },
                home_dir: '/Users/me',
            })
        ).toBe('/Users/me/.local/state/luca/ci-triage/log.jsonl')
    })
})

describe('parseTriageLog', () => {
    test('reads triage and outcome lines, and skips and counts bad ones', () => {
        const text = [
            JSON.stringify(triageLine()),
            '',
            'not json',
            JSON.stringify({ kind: 'triage', repo: 'me/repo' }),
            JSON.stringify(outcomeLine({ outcome: 'rerun-passed' })),
            JSON.stringify(outcomeLine({ outcome: 'green' as never })),
            JSON.stringify({ kind: 'other' }),
        ].join('\n')

        const log = parseTriageLog({ text })

        expect(log.skipped).toBe(4)
        expect(log.entries.map((entry) => entry.kind)).toEqual([
            'triage',
            'outcome',
        ])
    })

    test('an outcome line with no note gets a null note', () => {
        const { note: _note, ...bare } = outcomeLine()
        const log = parseTriageLog({ text: JSON.stringify(bare) })
        expect(log.entries[0]).toEqual(outcomeLine())
    })
})

describe('triageEntry', () => {
    const target: TriageTarget = {
        id: 'me/repo#12',
        repo: 'me/repo',
        pr: 12,
        sha: SHA,
        run_id: 345,
        attempt: 2,
        event: 'pull_request',
    }
    const cost = {
        ms: 10,
        llm_calls: 1,
        model_calls: {},
        input_tokens: 1,
        output_tokens: 1,
        cost_usd: 0.001,
    }

    test("an answered triage keeps Clef's numbers", () => {
        const result: CiTriageResult = {
            ...cost,
            error: null,
            answer: {
                decision: 'not_sure',
                decided_by: 'clef',
                confidence: 0.6,
                p_rerun: 0.6,
                p_fix: 0.4,
                hint: null,
                probabilities: { rerun: 0.6, fix_code: 0.3, fix_setup: 0.1 },
                cutoff: 0.74,
                clef_model: '@cf/cloudflare/clef',
                cause: 'x',
                evidence: [],
            },
        }
        expect(
            triageEntry({
                target,
                result,
                cutoff: 0.74,
                clef_model: '@cf/cloudflare/clef',
                timestamp: 'T',
            })
        ).toEqual(
            triageLine({
                timestamp: 'T',
                attempt: 2,
                decision: 'not_sure',
                confidence: 0.6,
                p_rerun: 0.6,
                p_fix: 0.4,
                hint: null,
            })
        )
    })

    test('a failed triage has nulls and the error', () => {
        const entry = triageEntry({
            target,
            result: { ...cost, answer: null, error: 'Clef: down' },
            cutoff: 0.8,
            clef_model: '@cf/cloudflare/clef-flash',
            timestamp: 'T',
        })
        expect(entry).toMatchObject({
            decision: null,
            confidence: null,
            p_rerun: null,
            p_fix: null,
            hint: null,
            decided_by: null,
            error: 'Clef: down',
            cutoff: 0.8,
        })
    })
})

describe('appendTriageLog and readTriageLog', () => {
    let dir = ''
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'triage-log-'))
    })
    afterEach(() => rmSync(dir, { recursive: true, force: true }))

    test('creates the folder, appends JSON lines, and reads them back', () => {
        const path = join(dir, 'deep', 'er', 'log.jsonl')
        expect(appendTriageLog({ path, entry: triageLine() })).toEqual({
            ok: true,
        })
        expect(appendTriageLog({ path, entry: outcomeLine() })).toEqual({
            ok: true,
        })
        expect(readFileSync(path, 'utf8').split('\n')).toHaveLength(3)
        expect(readTriageLog({ path })).toEqual({
            entries: [triageLine(), outcomeLine()],
            skipped: 0,
        })
    })

    test('a missing log is empty; a failed write comes back, never throws', () => {
        expect(readTriageLog({ path: join(dir, 'none.jsonl') })).toEqual({
            entries: [],
            skipped: 0,
        })
        const file = join(dir, 'file')
        writeFileSync(file, '')
        const wrote = appendTriageLog({
            path: join(file, 'log.jsonl'),
            entry: triageLine(),
        })
        expect(wrote.ok).toBe(false)
    })
})

describe('resolveOutcomes', () => {
    test('the latest outcome per run wins', () => {
        const outcomes = resolveOutcomes({
            entries: [
                outcomeLine({ outcome: 'rerun-failed' }),
                outcomeLine({ outcome: 'fixed' }),
                outcomeLine({ run_id: 9, outcome: 'unknown' }),
            ],
        })
        expect(outcomes.get('me/repo#345')?.outcome).toBe('fixed')
        expect(outcomes.get('me/repo#9')?.outcome).toBe('unknown')
    })

    test('a manual outcome beats a later auto one, and a later manual one beats it', () => {
        const manual = outcomeLine({ source: 'manual', outcome: 'unknown' })
        expect(
            resolveOutcomes({
                entries: [manual, outcomeLine({ outcome: 'fixed' })],
            }).get('me/repo#345')
        ).toEqual(manual)
        expect(
            resolveOutcomes({
                entries: [
                    manual,
                    outcomeLine({ source: 'manual', outcome: 'rerun-passed' }),
                ],
            }).get('me/repo#345')?.outcome
        ).toBe('rerun-passed')
    })
})

describe('latestTriages', () => {
    test('one per run, the latest with an answer, failed triages left out', () => {
        const runs = latestTriages({
            entries: [
                triageLine({ confidence: 0.6 }),
                triageLine({ run_id: 2 }),
                triageLine({ confidence: 0.8 }),
                triageLine({ decision: null, error: 'x' }),
                triageLine({ run_id: 3, decision: null, error: 'x' }),
            ],
        })
        expect(runs.map((run) => [run.run_id, run.confidence])).toEqual([
            [2, 0.9],
            [345, 0.8],
        ])
    })
})
