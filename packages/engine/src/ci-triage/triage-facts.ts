import { askClairic } from './clairic-client'
import type { ClairicField } from './clairic-client'
import type { createMeter } from './cost'
import { jobSignals, onlyConfigChanged, runHistory } from './failure-signals'
import { gatherEvidence } from './triage-evidence'
import type { EvidenceInputs } from './triage-evidence'
import { triageQuestion } from './triage-schemas'
import type { TriageTarget } from './triage-schemas'

import type { ClefCredentials } from '../jev/clef-client'

/**
 * The facts and signals `luca ci-triage` (#814) decides from:
 * Clairic fills the tool inputs from the question; plain code gathers every
 * piece of evidence in parallel; Clairic reads each failed job's trimmed
 * log into 7 facts; plain code computes the signals (`failure-signals.ts`);
 * and it all becomes one facts text for Clef and the writer.
 */

export const TIMEOUT_MS = 120_000

/** The Clairic model that fills the tool inputs and reads the logs. */
export const CLAIRIC_MODEL = '@cf/cloudflare/clairic'

/** Tool inputs Clairic fills from the question. */
export const INPUT_FIELDS: Record<string, ClairicField> = {
    repo: { type: 'text', instructions: 'the repository, as owner/name' },
    pr: { type: 'number', instructions: 'the pull request number' },
    sha: { type: 'text', instructions: 'the full commit SHA' },
    run_id: { type: 'number', instructions: 'the workflow run id' },
    branch: {
        type: 'text',
        instructions: "the PR's base branch, usually main",
    },
}

/**
 * The most failed jobs one triage reads with Clairic (one call each, in
 * parallel). A run with more failed jobs has the rest skipped, and the
 * facts text and the answer's evidence say which.
 */
export const MAX_FAILED_JOBS_READ = 5

/**
 * The first `max` failed jobs' logs (in the order `gh` listed them), and
 * the names of the jobs past the cap. Pure.
 *
 * @example
 * capFailedJobLogs({ logs: { a: 'x', b: 'y', c: 'z' }, max: 2 })
 * // { read: { a: 'x', b: 'y' }, skipped: ['c'] }
 */
export const capFailedJobLogs = ({
    logs,
    max,
}: {
    logs: Record<string, string>
    max: number
}): { read: Record<string, string>; skipped: string[] } => {
    const entries = Object.entries(logs)
    return {
        read: Object.fromEntries(entries.slice(0, max)),
        skipped: entries.slice(max).map(([job]) => job),
    }
}

/**
 * One line saying which failed jobs were not read, or `null` when none
 * were skipped. Pure.
 *
 * @example
 * skippedJobsNote({ skipped: ['lint', 'e2e'] })
 * // 'Only the first 5 failed jobs were read; skipped 2: lint, e2e'
 */
export const skippedJobsNote = ({
    skipped,
}: {
    skipped: string[]
}): string | null =>
    skipped.length === 0
        ? null
        : `Only the first ${MAX_FAILED_JOBS_READ} failed jobs were read; skipped ${skipped.length}: ${skipped.join(', ')}`

/** The most changed files the facts text lists. */
const MAX_FILES_SHOWN = 60

/**
 * The facts Clairic reads from each failed job's log: round 1's fields
 * without its `looks_flaky` and `setup_problem` guesses (dropped in round 2).
 */
export const LOG_FIELDS: Record<string, ClairicField> = {
    failing_step: {
        type: 'text',
        instructions: 'the CI step or check that failed',
    },
    failing_test: {
        type: 'text',
        instructions: 'the name of the failing test, if a test failed',
    },
    error_message: { type: 'text', instructions: 'the main error message' },
    file_line: {
        type: 'text',
        instructions: 'the file and line the error points at',
    },
    expected: {
        type: 'text',
        instructions: 'the expected value, if an assertion failed',
    },
    actual: {
        type: 'text',
        instructions: 'the actual value, if an assertion failed',
    },
    summary: {
        type: 'text',
        instructions: 'one line saying why the job failed',
    },
}

/** Runs a step and records its wall time in `timing_ms`. */
export type StepTimer = <T>(step: string, work: () => Promise<T>) => Promise<T>

/**
 * A step timer and the times it records, by step name.
 *
 * @example
 * const { timed, timing_ms } = createStepTimer()
 * await timed('tools', () => gatherEvidence({ inputs }))
 * timing_ms.tools // 812
 */
export const createStepTimer = (): {
    timed: StepTimer
    timing_ms: Record<string, number>
} => {
    const timing_ms: Record<string, number> = {}
    const timed: StepTimer = async (step, work) => {
        const at = performance.now()
        try {
            return await work()
        } finally {
            timing_ms[step] = Math.round(performance.now() - at)
        }
    }
    return { timed, timing_ms }
}

/** Clairic's text input, or `fallback` when it gave none. Pure. */
const textOr = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value !== '' ? value : fallback

/** Clairic's number input, or `fallback` when it gave no whole number. Pure. */
const numberOr = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isInteger(value) && value > 0
        ? value
        : fallback

/** What `collectTriageFacts` hands back. */
export type TriageFacts =
    | {
          ok: true
          question: string
          /** Each failed job's Clairic facts, by job name. */
          job_facts: Record<string, Record<string, unknown>>
          signals: Record<string, unknown>
          /** Failed jobs past `MAX_FAILED_JOBS_READ`, not read. */
          skipped_jobs: string[]
          /** The facts text Clef and the writer read. */
          facts: string
      }
    | { ok: false; error: string }

/**
 * Steps 1 to 4 of a triage, timed by
 * `timed`, metered by `meter`, and recorded into `trace` (Clairic's
 * inputs, the tool output sizes, the changed files, the log sizes, the job
 * facts and the signals). Never throws for a failed call: Clairic failing
 * to fill the inputs is `{ ok: false }`, a failed log read is that job's
 * `{ error }`, a failed `gh` call is its text.
 *
 * @example
 * const read = await collectTriageFacts({ credentials, kase, meter, timed, trace })
 * if (read.ok) console.log(read.signals)
 */
export const collectTriageFacts = async ({
    credentials,
    kase,
    meter,
    timed,
    trace,
}: {
    credentials: ClefCredentials
    kase: TriageTarget
    meter: ReturnType<typeof createMeter>
    timed: StepTimer
    trace: Record<string, unknown>
}): Promise<TriageFacts> => {
    const question = triageQuestion({ kase })
    // 1. Clairic fills the tool inputs from the question.
    const filled = await timed('clairic_args', () =>
        askClairic({
            credentials,
            model: CLAIRIC_MODEL,
            state: question,
            fields: INPUT_FIELDS,
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
    )
    if (!filled.ok)
        return { ok: false, error: `Clairic (inputs): ${filled.error}` }
    meter.add({
        model: CLAIRIC_MODEL,
        input_tokens: filled.input_tokens,
        output_tokens: filled.output_tokens,
    })
    const inputs: EvidenceInputs = {
        repo: textOr(filled.answers.repo, kase.repo),
        pr: numberOr(filled.answers.pr, kase.pr),
        sha: textOr(filled.answers.sha, kase.sha),
        run_id: numberOr(filled.answers.run_id, kase.run_id),
        branch: textOr(filled.answers.branch, 'main'),
        attempt: kase.attempt,
        event: kase.event,
    }
    trace.clairic_inputs = filled.answers
    trace.inputs_match_case =
        inputs.repo === kase.repo &&
        inputs.pr === kase.pr &&
        inputs.sha === kase.sha &&
        inputs.run_id === kase.run_id

    // 2. Every tool, in parallel.
    const evidence = await timed('tools', () => gatherEvidence({ inputs }))
    trace.tool_outputs_chars = Object.fromEntries(
        Object.entries(evidence.outputs).map(([name, text]) => [
            name,
            text.length,
        ])
    )
    trace.changed_files = evidence.changed_files
    trace.log_chars = Object.fromEntries(
        Object.entries(evidence.logs).map(([job, log]) => [job, log.length])
    )

    // 3. Clairic reads each failed job's log into facts, up to the cap.
    const { read: logs, skipped: skipped_jobs } = capFailedJobLogs({
        logs: evidence.logs,
        max: MAX_FAILED_JOBS_READ,
    })
    trace.skipped_jobs = skipped_jobs
    const job_facts: Record<string, Record<string, unknown>> = {}
    await timed('clairic_logs', () =>
        Promise.all(
            Object.entries(logs).map(async ([job, log]) => {
                const read = await askClairic({
                    credentials,
                    model: CLAIRIC_MODEL,
                    state: log,
                    fields: LOG_FIELDS,
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                })
                if (!read.ok) {
                    job_facts[job] = { error: read.error }
                    return
                }
                meter.add({
                    model: CLAIRIC_MODEL,
                    input_tokens: read.input_tokens,
                    output_tokens: read.output_tokens,
                })
                job_facts[job] = read.answers
            })
        )
    )
    trace.job_facts = job_facts

    // 4. Plain-code signals.
    const signals = await timed('signals', async () => ({
        changed_files_from: evidence.changed_files_from,
        only_config_changed: onlyConfigChanged({
            changed_files: evidence.changed_files,
        }),
        jobs: Object.fromEntries(
            Object.entries(logs).map(([job, log]) => [
                job,
                jobSignals({
                    log,
                    facts: job_facts[job] ?? {},
                    changed_files: evidence.changed_files,
                }),
            ])
        ),
        history: runHistory({
            test_history: evidence.test_history,
            run_attempts: evidence.run_attempts,
            attempt: kase.attempt,
        }),
    }))
    trace.signals = signals

    const files = evidence.changed_files
    const facts = [
        `Question: ${question}`,
        `PR title: ${evidence.pr_title ?? '(unknown)'}`,
        `Changed files (${files.length}, from the ${evidence.changed_files_from}):\n${files.slice(0, MAX_FILES_SHOWN).join('\n')}${files.length > MAX_FILES_SHOWN ? '\n…' : ''}`,
        `Changesets: ${evidence.changesets.length === 0 ? 'none' : evidence.changesets.join(', ')}`,
        `Failed jobs (attempt ${kase.attempt}):\n${evidence.failed_jobs.map((job) => `- ${job.name}: failed steps: ${job.failed_steps}`).join('\n') || '(none listed)'}`,
        `Facts read from each failed job's log:\n${JSON.stringify(job_facts, null, 2)}`,
        skippedJobsNote({ skipped: skipped_jobs }),
        `Signals:\n${JSON.stringify(signals, null, 2)}`,
    ]
        .filter((part) => part !== null)
        .join('\n\n')
    return { ok: true, question, job_facts, signals, skipped_jobs, facts }
}
