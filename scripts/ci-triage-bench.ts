#!/usr/bin/env bun
/**
 * Races the two CI triage pipelines of the POC (#814), all-LLM and System
 * One, on the hand-labeled cases in `packages/engine/src/ci-triage/cases.json`.
 * Each case runs both pipelines one after the other (never in parallel, so
 * timings are clean). Writes every run's metrics and trace to
 * `<tmpdir>/ci-triage-poc-results.json` (private paths redacted) and
 * prints a markdown table. Read-only on GitHub: the tools only use
 * `gh pr view`, `gh run view` and `gh api` GETs.
 *
 * Usage: bun scripts/ci-triage-bench.ts [--case <id>]... [--runs <n>]
 */
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { runAllLlm } from '../packages/engine/src/ci-triage/all-llm-triage'
import { runSystemOne } from '../packages/engine/src/ci-triage/system-one-triage'
import { loadCases } from '../packages/engine/src/ci-triage/triage-schemas'
import type { RunMetrics } from '../packages/engine/src/ci-triage/triage-schemas'
import { loadDecisionModelCredentials } from '../packages/engine/src/jev/decision-model-credentials'
import { redactPrivatePaths } from '../packages/engine/src/tracker/redact-private-paths'

/** Raw results stay out of the repo: they are over the file-size limit. */
const RESULTS_FILE = join(tmpdir(), 'ci-triage-poc-results.json')

/** `--case` values and `--runs`, from argv. */
const parseArgs = (argv: string[]): { case_ids: string[]; runs: number } => {
    const case_ids: string[] = []
    let runs = 1
    for (let i = 0; i < argv.length; i += 1) {
        const value = argv[i + 1]
        if (argv[i] === '--case' && value !== undefined) {
            case_ids.push(value)
            i += 1
        } else if (argv[i] === '--runs' && value !== undefined) {
            runs = Math.max(1, Number.parseInt(value, 10) || 1)
            i += 1
        }
    }
    return { case_ids, runs }
}

const credentials = await loadDecisionModelCredentials({
    env: process.env,
    home: homedir(),
})
if (!credentials.ok) {
    console.error(
        `Missing ${credentials.missing.join(', ')} in Luca's env file.`
    )
    process.exit(1)
}

const { case_ids, runs } = parseArgs(process.argv.slice(2))
const cases = loadCases().filter(
    (kase) => case_ids.length === 0 || case_ids.includes(kase.id)
)
const results: (RunMetrics & { run: number; verdict_right: boolean | null })[] =
    []

for (let run = 1; run <= runs; run += 1) {
    for (const kase of cases) {
        for (const pipeline of [runAllLlm, runSystemOne]) {
            const metrics = await pipeline({ credentials, kase })
            const verdict_right =
                metrics.answer === null
                    ? null
                    : metrics.answer.verdict === kase.truth.verdict
            results.push({ ...metrics, run, verdict_right })
            console.error(
                `run ${run} ${kase.id} ${metrics.pipeline}: ${metrics.answer?.verdict ?? `error: ${metrics.error}`} (${metrics.ms} ms)`
            )
        }
    }
}

const body = JSON.stringify(
    {
        generated_at: new Date().toISOString(),
        note: 'Clef reports no usage; its input tokens are estimated as ceil(JSON.stringify({state, questions}).length / 4). Clairic output tokens are counted but not billed.',
        cases,
        results,
    },
    null,
    2
)
await Bun.write(RESULTS_FILE, redactPrivatePaths({ text: body }))

const rows = results.map((r) =>
    [
        r.case_id,
        r.pipeline,
        r.answer?.verdict ?? `error`,
        r.verdict_right === null ? '-' : r.verdict_right ? 'yes' : 'no',
        r.ms,
        r.llm_calls,
        `${r.input_tokens}/${r.output_tokens}`,
        `$${r.cost_usd.toFixed(5)}`,
    ].join(' | ')
)
console.log(
    [
        '| case | pipeline | verdict | verdict right? | ms | LLM calls | tokens in/out | cost |',
        '|---|---|---|---|---|---|---|---|',
        ...rows.map((row) => `| ${row} |`),
    ].join('\n')
)
console.log(`\nWrote ${results.length} runs to ${RESULTS_FILE}`)
