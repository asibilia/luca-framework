import { describe, expect, test } from 'bun:test'

import {
    capFailedJobLogs,
    MAX_FAILED_JOBS_READ,
    skippedJobsNote,
} from './triage-facts'

/** Logs for `count` failed jobs, named `job 1` to `job <count>`. */
const logsFor = (count: number): Record<string, string> =>
    Object.fromEntries(
        Array.from({ length: count }, (_, i) => [
            `job ${i + 1}`,
            `log ${i + 1}`,
        ])
    )

describe('capFailedJobLogs', () => {
    test('caps one triage at 5 failed jobs', () => {
        expect(MAX_FAILED_JOBS_READ).toBe(5)
    })

    test('reads every job when there are no more than the cap', () => {
        const out = capFailedJobLogs({
            logs: logsFor(MAX_FAILED_JOBS_READ),
            max: MAX_FAILED_JOBS_READ,
        })
        expect(Object.keys(out.read)).toHaveLength(MAX_FAILED_JOBS_READ)
        expect(out.skipped).toEqual([])
    })

    test('reads the first jobs in order and names the rest as skipped', () => {
        const out = capFailedJobLogs({
            logs: logsFor(8),
            max: MAX_FAILED_JOBS_READ,
        })
        expect(out.read).toEqual(logsFor(5))
        expect(out.skipped).toEqual(['job 6', 'job 7', 'job 8'])
    })
})

describe('skippedJobsNote', () => {
    test('says nothing when no job was skipped', () => {
        expect(skippedJobsNote({ skipped: [] })).toBeNull()
    })

    test('names the skipped jobs and the cap', () => {
        expect(skippedJobsNote({ skipped: ['lint', 'e2e'] })).toBe(
            'Only the first 5 failed jobs were read; skipped 2: lint, e2e'
        )
    })
})
