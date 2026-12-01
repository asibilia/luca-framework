#!/usr/bin/env bun
/**
 * Races the CI triage pipelines of the POC (#814), all-LLM, System One and
 * System One v2, on the hand-labeled cases in
 * `packages/engine/src/ci-triage/cases.json`. Each case runs the pipelines
 * one after the other (never in parallel, so timings are clean). Writes
 * every run's metrics and trace to `<tmpdir>/ci-triage-poc-results.json`
 * (private paths redacted) and prints a per-run table and a summary per
 * pipeline. Read-only on GitHub: the tools only use `gh pr view`,
 * `gh run view` and `gh api` GETs.
 *
 * Usage: bun scripts/ci-triage-bench.ts [--case <id>]... [--pipeline <name>]... [--runs <n>]
 */
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { benchSummary } from './ci-triage-bench-summary'
import type { BenchResult } from './ci-triage-bench-summary'

import { runAllLlm } from '../packages/engine/src/ci-triage/all-llm-triage'
import { runSystemOne } from '../packages/engine/src/ci-triage/system-one-triage'
import { runSystemOneV2 } from '../packages/engine/src/ci-triage/system-one-v2-triage'
import {
    loadCases,
    PipelineSchema,
} from '../packages/engine/src/ci-triage/triage-schemas'
import type {
    Pipeline,
    RunMetrics,
    TriageCase,
} from '../packages/engine/src/ci-triage/triage-schemas'
import type { ClefCredentials } from '../packages/engine/src/jev/clef-client'
import { loadDecisionModelCredentials } from '../packages/engine/src/jev/decision-model-credentials'
import { redactPrivatePaths } from '../packages/engine/src/tracker/redact-private-paths'

/** Raw results stay out of the repo: they are over the file-size limit. */
const RESULTS_FILE = join(tmpdir(), 'ci-triage-poc-results.json')

const PIPELINES: Record<
    Pipeline,
    (args: {
        credentials: ClefCredentials
        kase: TriageCase
    }) => Promise<RunMetrics>
> = {
    all_llm: runAllLlm,
    system_one: runSystemOne,
    system_one_v2: runSystemOneV2,
}

/** `--case`, `--pipeline` values and `--runs`, from argv. */
const parseArgs = (
    argv: string[]
): { case_ids: string[]; pipelines: Pipeline[]; runs: number } => {
    const case_ids: string[] = []
    const pipelines: Pipeline[] = []
    let runs = 1
    for (let i = 0; i < argv.length; i += 1) {
        const value = argv[i + 1]
        if (argv[i] === '--case' && value !== undefined) {
            case_ids.push(value)
            i += 1
        } else if (argv[i] === '--pipeline' && value !== undefined) {
            const parsed = PipelineSchema.safeParse(value)
            if (!parsed.success) {
                console.error(
                    `Unknown pipeline ${value}: use ${PipelineSchema.options.join(', ')}`
                )
                process.exit(2)
            }
            pipelines.push(parsed.data)
            i += 1
        } else if (argv[i] === '--runs' && value !== undefined) {
            runs = Math.max(1, Number.parseInt(value, 10) || 1)
            i += 1
        }
    }
    return {
        case_ids,
        pipelines: pipelines.length > 0 ? pipelines : PipelineSchema.options,
        runs,
    }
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

const { case_ids, pipelines, runs } = parseArgs(process.argv.slice(2))
const cases = loadCases().filter(
    (kase) => case_ids.length === 0 || case_ids.includes(kase.id)
)
const results: BenchResult[] = []

for (let run = 1; run <= runs; run += 1) {
    for (const kase of cases) {
        for (const pipeline of pipelines) {
            const metrics = await PIPELINES[pipeline]({ credentials, kase })
            const verdict_right =
                metrics.answer === null
                    ? null
                    : metrics.answer.verdict === kase.truth.verdict
            results.push({
                ...metrics,
                run,
                truth_verdict: kase.truth.verdict,
                verdict_right,
            })
            console.error(
                `run ${run} ${kase.id} ${metrics.pipeline}: ${metrics.answer?.verdict ?? `error: ${metrics.error}`} (${metrics.ms} ms)`
            )
        }
    }
}

const body = JSON.stringify(
    {
        generated_at: new Date().toISOString(),
        note: 'Clef reports no usage; its input tokens are estimated as ceil(JSON.stringify(request).length / 4). Clairic output tokens are counted but not billed.',
        cases,
        results,
    },
    null,
    2
)
await Bun.write(RESULTS_FILE, redactPrivatePaths({ text: body }))

const rows = results.map((r) =>
    [
        r.run,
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
        '| run | case | pipeline | verdict | verdict right? | ms | LLM calls | tokens in/out | cost |',
        '|---|---|---|---|---|---|---|---|---|',
        ...rows.map((row) => `| ${row} |`),
    ].join('\n')
)
console.log(`\n${benchSummary({ results, pipelines })}`)
console.log(`\nWrote ${results.length} runs to ${RESULTS_FILE}`)
