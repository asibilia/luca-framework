import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { appendTriageLog, readTriageLog } from './triage-log'
import { outcomeLine, SHA, triageLine } from './triage-log-test-helpers'
import { classifyOutcome, detectOutcomes, fetchOutcome } from './triage-outcome'
import type { GhCall, HeadRun, RunNow } from './triage-outcome'

/** Finding what happened to a triaged run, read-only (#814). */

const NEW_SHA = 'b'.repeat(40)
const triage = { attempt: 1, head_sha: SHA }

const runNow = (over: Partial<RunNow> = {}): RunNow => ({
    run_attempt: 2,
    status: 'completed',
    conclusion: 'success',
    head_sha: SHA,
    workflow_id: 77,
    ...over,
})

const headRun = (over: Partial<HeadRun> = {}): HeadRun => ({
    status: 'completed',
    conclusion: 'success',
    created_at: '2026-12-01T12:00:00Z',
    ...over,
})

describe('classifyOutcome', () => {
    test('a later attempt on the same commit: green is rerun-passed, red is rerun-failed', () => {
        expect(
            classifyOutcome({
                triage,
                run: runNow(),
                pr_head: null,
                head_runs: [],
            })
        ).toBe('rerun-passed')
        expect(
            classifyOutcome({
                triage,
                run: runNow({ conclusion: 'failure' }),
                pr_head: null,
                head_runs: [],
            })
        ).toBe('rerun-failed')
    })

    test('no later attempt, one still running, or one cancelled stays pending', () => {
        for (const run of [
            runNow({ run_attempt: 1 }),
            runNow({ status: 'in_progress', conclusion: null }),
            runNow({ conclusion: 'cancelled' }),
            null,
        ]) {
            expect(
                classifyOutcome({ triage, run, pr_head: null, head_runs: [] })
            ).toBeNull()
        }
    })

    test('a new head whose newest completed run of the workflow is green is fixed', () => {
        expect(
            classifyOutcome({
                triage,
                run: runNow({ run_attempt: 1 }),
                pr_head: NEW_SHA,
                head_runs: [
                    headRun({
                        conclusion: 'failure',
                        created_at: '2026-12-01T11:00:00Z',
                    }),
                    headRun(),
                    headRun({
                        status: 'in_progress',
                        conclusion: null,
                        created_at: '2026-12-01T13:00:00Z',
                    }),
                ],
            })
        ).toBe('fixed')
    })

    test('a new head that is red, not done, or the same head stays pending', () => {
        const run = runNow({ run_attempt: 1 })
        expect(
            classifyOutcome({
                triage,
                run,
                pr_head: NEW_SHA,
                head_runs: [
                    headRun(),
                    headRun({
                        conclusion: 'failure',
                        created_at: '2026-12-01T13:00:00Z',
                    }),
                ],
            })
        ).toBeNull()
        expect(
            classifyOutcome({ triage, run, pr_head: NEW_SHA, head_runs: [] })
        ).toBeNull()
        expect(
            classifyOutcome({
                triage,
                run,
                pr_head: SHA,
                head_runs: [headRun()],
            })
        ).toBeNull()
    })
})

/** A fake `gh` answering by the first matching fragment of its arguments. */
const fakeGh =
    (answers: Record<string, string>, calls: string[][] = []): GhCall =>
    async (args) => {
        calls.push(args)
        const joined = args.join(' ')
        const hit = Object.entries(answers).find(([part]) =>
            joined.includes(part)
        )
        return hit?.[1] ?? 'gh failed (exit 1): not found'
    }

describe('fetchOutcome', () => {
    test('stops after the run when a rerun decides it', async () => {
        const calls: string[][] = []
        const gh = fakeGh(
            { 'actions/runs/345': JSON.stringify(runNow()) },
            calls
        )
        expect(await fetchOutcome({ triage: triageLine(), gh })).toBe(
            'rerun-passed'
        )
        expect(calls).toHaveLength(1)
    })

    test("reads the PR's head and the workflow's runs on it", async () => {
        const calls: string[][] = []
        const gh = fakeGh(
            {
                'actions/runs/345': JSON.stringify(runNow({ run_attempt: 1 })),
                headRefOid: `${NEW_SHA}\n`,
                [`workflows/77/runs?head_sha=${NEW_SHA}`]: JSON.stringify([
                    headRun(),
                ]),
            },
            calls
        )
        expect(await fetchOutcome({ triage: triageLine(), gh })).toBe('fixed')
        expect(calls).toHaveLength(3)
    })

    test('no PR, or a gh failure, stays pending', async () => {
        const gh = fakeGh({
            'actions/runs/345': JSON.stringify(runNow({ run_attempt: 1 })),
        })
        expect(
            await fetchOutcome({ triage: triageLine({ pr: 0 }), gh })
        ).toBeNull()
        expect(
            await fetchOutcome({ triage: triageLine(), gh: fakeGh({}) })
        ).toBeNull()
    })
})

describe('detectOutcomes', () => {
    let dir = ''
    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'triage-outcome-'))
    })
    afterEach(() => rmSync(dir, { recursive: true, force: true }))

    test('checks only runs with no outcome, and appends what it finds as auto', async () => {
        const path = join(dir, 'log.jsonl')
        for (const entry of [
            triageLine(),
            triageLine({ run_id: 400 }),
            triageLine({ run_id: 500, decision: null, error: 'x' }),
            outcomeLine({ run_id: 400, source: 'manual', outcome: 'unknown' }),
        ])
            appendTriageLog({ path, entry })
        const calls: string[][] = []
        const gh = fakeGh(
            { 'actions/runs/345': JSON.stringify(runNow()) },
            calls
        )

        const summary = await detectOutcomes({ path, gh, now: () => 'NOW' })

        expect(summary.checked).toBe(1)
        expect(summary.found).toEqual([
            outcomeLine({ timestamp: 'NOW', outcome: 'rerun-passed' }),
        ])
        expect(calls.every((args) => !args.join(' ').includes('/400'))).toBe(
            true
        )
        expect(readTriageLog({ path }).entries.at(-1)).toEqual(
            outcomeLine({ timestamp: 'NOW', outcome: 'rerun-passed' })
        )

        const again = await detectOutcomes({ path, gh, now: () => 'NOW' })
        expect(again.checked).toBe(0)
    })
})
