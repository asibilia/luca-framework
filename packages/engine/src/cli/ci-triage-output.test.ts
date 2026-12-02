import { describe, expect, test } from 'bun:test'

import { ciTriageJson, formatTriage } from './ci-triage-output'

import type {
    CiTriageAnswer,
    CiTriageResult,
    TriageTarget,
} from '../ci-triage/triage-schemas'

/** What `luca ci-triage` prints for its two-step answer (#814). */

const TARGET: TriageTarget = {
    id: 'me/repo#7',
    repo: 'me/repo',
    pr: 7,
    sha: '0123456789abcdef0123456789abcdef01234567',
    run_id: 345,
    attempt: 1,
    event: 'pull_request',
}

const BASE: Omit<CiTriageAnswer, 'decision' | 'hint'> = {
    decided_by: 'clef',
    confidence: 0.95,
    p_rerun: 0.05,
    p_fix: 0.95,
    probabilities: { rerun: 0.05, fix_code: 0.836, fix_setup: 0.114 },
    cutoff: 0.74,
    clef_model: '@cf/cloudflare/clef',
    cause: 'The lint step failed on src/a.ts.',
    evidence: ['eslint: 1 error'],
}

const result = (answer: CiTriageAnswer | null): CiTriageResult => ({
    ms: 9800,
    llm_calls: answer === null || answer.decision === 'not_sure' ? 0 : 1,
    model_calls: {},
    input_tokens: 0,
    output_tokens: 0,
    cost_usd: 0.0018,
    answer,
    error: answer === null ? 'Clef: timed out' : null,
    trace: { signals: { only_config_changed: false }, job_facts: {} },
})

describe("luca ci-triage's output", () => {
    test('a rerun and a fix name the decision and Clef; a fix says its hint is only a hint', () => {
        const rerun = formatTriage({
            target: TARGET,
            result: result({
                ...BASE,
                decision: 'rerun',
                confidence: 0.97,
                p_rerun: 0.97,
                p_fix: 0.03,
                hint: null,
            }),
        })
        expect(rerun).toContain('Verdict: rerun (Clef 0.97)')
        expect(rerun).not.toContain('hint')
        const fix = formatTriage({
            target: TARGET,
            result: result({
                ...BASE,
                decision: 'fix',
                hint: { kind: 'code', p: 0.88 },
            }),
        })
        expect(fix).toContain('Verdict: fix (Clef 0.95) — hint: code 0.88')
        expect(fix).toContain('Hint, not a decision: likely a file in the repo')
        expect(fix).toContain('  - eslint: 1 error')
    })

    test("not sure asks a human with rerun vs fix and Clef's three-way probabilities", () => {
        const text = formatTriage({
            target: TARGET,
            result: result({
                ...BASE,
                decision: 'not_sure',
                confidence: 0.52,
                p_rerun: 0.48,
                p_fix: 0.52,
                probabilities: { rerun: 0.48, fix_code: 0.3, fix_setup: 0.22 },
                hint: null,
                cause: 'test: bun test: a clock test failed',
                evidence: [],
                facts: {},
                signals: {},
            }),
        })
        expect(text).toContain('Not sure — ask a human (rerun 0.48 / fix 0.52)')
        expect(text).toContain(
            "Clef's three-way: rerun 0.48, fix_code 0.30, fix_setup 0.22 (cutoff 0.74)"
        )
        expect(text).toContain(
            'What the logs say: test: bun test: a clock test failed'
        )
    })

    test('--json has the two-step fields, and nulls when the triage failed', () => {
        const fix = ciTriageJson({
            target: TARGET,
            result: result({
                ...BASE,
                decision: 'fix',
                hint: { kind: 'setup', p: 0.71 },
            }),
            cutoff: 0.74,
            clef_model: '@cf/cloudflare/clef',
        })
        expect(fix).toMatchObject({
            decision: 'fix',
            confidence: 0.95,
            p_rerun: 0.05,
            p_fix: 0.95,
            hint: { kind: 'setup', p: 0.71 },
            probabilities: BASE.probabilities,
            cutoff: 0.74,
            clef_model: '@cf/cloudflare/clef',
            decided_by: 'clef',
            cause: BASE.cause,
            evidence: BASE.evidence,
            signals: { only_config_changed: false },
            cost_usd: 0.0018,
            ms: 9800,
            llm_calls: 1,
        })
        const failed = ciTriageJson({
            target: TARGET,
            result: result(null),
            cutoff: 0.74,
            clef_model: '@cf/cloudflare/clef',
        })
        expect(failed).toMatchObject({
            decision: null,
            hint: null,
            decided_by: null,
            error: 'Clef: timed out',
        })
    })
})
