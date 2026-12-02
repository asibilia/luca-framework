import type { OutcomeEntry, TriageEntry } from './triage-log'

/** Test helpers: CI triage log lines (#814), with any field overridden. */

/** The commit the sample triage ran on. */
export const SHA = 'a'.repeat(40)

/** A sample `triage` line: a confident fix on me/repo run 345. */
export const triageLine = (over: Partial<TriageEntry> = {}): TriageEntry => ({
    kind: 'triage',
    timestamp: '2026-12-01T10:00:00.000Z',
    repo: 'me/repo',
    pr: 12,
    run_id: 345,
    attempt: 1,
    head_sha: SHA,
    decision: 'fix',
    confidence: 0.9,
    p_rerun: 0.1,
    p_fix: 0.9,
    hint: { kind: 'code', p: 0.8 },
    cutoff: 0.74,
    clef_model: '@cf/cloudflare/clef',
    decided_by: 'clef',
    error: null,
    ...over,
})

/** A sample `outcome` line: run 345 fixed, found by auto-detect. */
export const outcomeLine = (
    over: Partial<OutcomeEntry> = {}
): OutcomeEntry => ({
    kind: 'outcome',
    timestamp: '2026-12-01T11:00:00.000Z',
    repo: 'me/repo',
    run_id: 345,
    outcome: 'fixed',
    source: 'auto',
    note: null,
    ...over,
})
