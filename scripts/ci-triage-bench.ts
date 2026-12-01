#!/usr/bin/env bun
/**
 * Races the CI triage pipelines of the POC (#814), all-LLM, System One,
 * System One v2 and v3 ("Clef decides", with full Clef or clef-flash), on
 * hand-labeled cases: the repo's `packages/engine/src/ci-triage/cases.json`
 * (the tuning set), or `--cases-file <path>` (same shape). `--set <label>`
 * (such as `tuning` or `holdout`) is only stored in the output. Each case
 * runs the pipelines one after the other (never in parallel, so timings are
 * clean). Writes every run's metrics and trace to
 * `<tmpdir>/ci-triage-poc-results.json`, or `--out <path>` (private paths
 * redacted), and prints a per-run table and a summary per pipeline.
 * Read-only on GitHub: the tools only use `gh pr view`, `gh run view` and
 * `gh api` GETs.
 *
 * Usage: bun scripts/ci-triage-bench.ts [--cases-file <path>] [--set <label>]
 *   [--case <id>]... [--pipeline <name>]... [--runs <n>] [--out <path>]
 */
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { benchSummary } from './ci-triage-bench-summary'
import type { BenchResult } from './ci-triage-bench-summary'

import { runAllLlm } from '../packages/engine/src/ci-triage/all-llm-triage'
import { runSystemOne } from '../packages/engine/src/ci-triage/system-one-triage'
import { runSystemOneV2 } from '../packages/engine/src/ci-triage/system-one-v2-triage'
import { runSystemOneV3 } from '../packages/engine/src/ci-triage/system-one-v3-triage'
import {
    loadCases,
    parseCases,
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
const DEFAULT_RESULTS_FILE = join(tmpdir(), 'ci-triage-poc-results.json')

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
    system_one_v3: (args) => runSystemOneV3(args),
    system_one_v3_flash: (args) =>
        runSystemOneV3({ ...args, clef_model: '@cf/cloudflare/clef-flash' }),
}

/** What the bench's flags ask for. */
type BenchArgs = {
    case_ids: string[]
    pipelines: Pipeline[]
    runs: number
    cases_file: string | null
    set: string | null
    out: string
}

/** The bench's flags, from argv. */
const parseArgs = (argv: string[]): BenchArgs => {
    const case_ids: string[] = []
    const pipelines: Pipeline[] = []
    let runs = 1
    let cases_file: string | null = null
    let set: string | null = null
    let out = DEFAULT_RESULTS_FILE
    for (let i = 0; i < argv.length; i += 1) {
        const value = argv[i + 1]
        if (argv[i] === '--cases-file' && value !== undefined) {
            cases_file = value
            i += 1
        } else if (argv[i] === '--set' && value !== undefined) {
            set = value
            i += 1
        } else if (argv[i] === '--out' && value !== undefined) {
            out = value
            i += 1
        } else if (argv[i] === '--case' && value !== undefined) {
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
        cases_file,
        set,
        out,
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

const { case_ids, pipelines, runs, cases_file, set, out } = parseArgs(
    process.argv.slice(2)
)
const allCases =
    cases_file === null
        ? loadCases()
        : parseCases({
              raw: await Bun.file(cases_file).json(),
              source: cases_file,
          })
const cases = allCases.filter(
    (kase) => case_ids.length === 0 || case_ids.includes(kase.id)
)
const results: BenchResult[] = []

for (let run = 1; run <= runs; run += 1) {
    for (const kase of cases) {
        for (const pipeline of pipelines) {
            const metrics = await PIPELINES[pipeline]({ credentials, kase })
            const verdict_right =
                metrics.answer === null || metrics.answer.verdict === 'not_sure'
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
        set,
        cases_file: cases_file ?? 'packages/engine/src/ci-triage/cases.json',
        pipelines,
        runs,
        note: 'Clef reports no usage; its input tokens are estimated as ceil(JSON.stringify(request).length / 4). Clairic output tokens are counted but not billed.',
        cases,
        results,
    },
    null,
    2
)
await Bun.write(out, redactPrivatePaths({ text: body }))

const rows = results.map((r) =>
    [
        r.run,
        r.case_id,
        r.pipeline,
        r.answer === null
            ? 'error'
            : 'confidence' in r.answer
              ? `${r.answer.verdict} (${r.answer.confidence.toFixed(2)})`
              : r.answer.verdict,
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
console.log(
    `\nWrote ${results.length} runs${set === null ? '' : ` (set ${set})`} to ${out}`
)
