import maxBy from 'lodash/maxBy'
import { z } from 'zod'

import { gh as realGh } from './gh-tools'
import {
    appendTriageLog,
    latestTriages,
    readTriageLog,
    resolveOutcomes,
    runKey,
} from './triage-log'
import type { Outcome, OutcomeEntry, TriageEntry } from './triage-log'

/**
 * Finds what happened to triaged runs (#814), reading GitHub only (`gh api`
 * GETs and `gh pr view`). A rerun of the same commit that finished is
 * `rerun-passed` or `rerun-failed`; a newer commit on the PR whose run of
 * the same workflow went green is `fixed`. Anything else stays pending.
 * The classification is pure (`classifyOutcome`); fetching is a thin layer.
 */

/** The run as it is now, from `repos/{repo}/actions/runs/{id}`. */
export const RunNowSchema = z.object({
    run_attempt: z.number().int().positive(),
    status: z.string(),
    conclusion: z.string().nullable(),
    head_sha: z.string(),
    workflow_id: z.number().int().positive(),
})

export type RunNow = z.infer<typeof RunNowSchema>

/** One run of the same workflow on the PR's newer head. */
export const HeadRunSchema = z.object({
    status: z.string(),
    conclusion: z.string().nullable(),
    created_at: z.string(),
})

export type HeadRun = z.infer<typeof HeadRunSchema>

/**
 * A triaged run's outcome from what GitHub says now, or `null` (pending).
 * A later attempt that completed on the same commit decides first:
 * `success` is `rerun-passed`, `failure` is `rerun-failed`. Otherwise, when
 * the PR's head moved, the newest completed run of the same workflow on
 * the new head decides: `success` is `fixed`. Pure.
 *
 * @example
 * classifyOutcome({ triage, run: { run_attempt: 2, status: 'completed', conclusion: 'success', head_sha: triage.head_sha, workflow_id: 9 }, pr_head: null, head_runs: [] })
 * // 'rerun-passed'
 * classifyOutcome({ triage, run, pr_head: 'b…', head_runs: [{ status: 'completed', conclusion: 'success', created_at: '…' }] })
 * // 'fixed'
 */
export const classifyOutcome = ({
    triage,
    run,
    pr_head,
    head_runs,
}: {
    triage: Pick<TriageEntry, 'attempt' | 'head_sha'>
    run: RunNow | null
    pr_head: string | null
    head_runs: HeadRun[]
}): Outcome | null => {
    if (
        run !== null &&
        run.run_attempt > triage.attempt &&
        run.status === 'completed' &&
        run.head_sha === triage.head_sha
    ) {
        if (run.conclusion === 'success') return 'rerun-passed'
        if (run.conclusion === 'failure') return 'rerun-failed'
    }
    if (pr_head === null || pr_head === triage.head_sha) return null
    const newest = maxBy(
        head_runs.filter((one) => one.status === 'completed'),
        (one) => Date.parse(one.created_at)
    )
    return newest?.conclusion === 'success' ? 'fixed' : null
}

/** A read-only `gh` call: its stdout, or why it failed (never throws). */
export type GhCall = (args: string[]) => Promise<string>

/** Parses `gh`'s JSON output with `schema`, or `null`. */
const ghJson = async <S extends z.ZodType>({
    gh,
    args,
    schema,
}: {
    gh: GhCall
    args: string[]
    schema: S
}): Promise<z.infer<S> | null> => {
    try {
        const parsed = schema.safeParse(JSON.parse(await gh(args)))
        return parsed.success ? parsed.data : null
    } catch {
        return null
    }
}

/**
 * Fetches what GitHub says now about one triaged run and classifies it.
 * Read-only: the run, then (only if needed) the PR's head and the
 * workflow's runs on it.
 *
 * @example
 * await fetchOutcome({ triage, gh }) // 'rerun-failed' | 'fixed' | … | null
 */
export const fetchOutcome = async ({
    triage,
    gh,
}: {
    triage: TriageEntry
    gh: GhCall
}): Promise<Outcome | null> => {
    const run = await ghJson({
        gh,
        args: [
            'api',
            `repos/${triage.repo}/actions/runs/${triage.run_id}`,
            '-q',
            '{run_attempt, status, conclusion, head_sha, workflow_id}',
        ],
        schema: RunNowSchema,
    })
    const rerun = classifyOutcome({
        triage,
        run,
        pr_head: null,
        head_runs: [],
    })
    if (rerun !== null || run === null || triage.pr === 0) return rerun
    const head = (
        await gh([
            'pr',
            'view',
            String(triage.pr),
            '-R',
            triage.repo,
            '--json',
            'headRefOid',
            '-q',
            '.headRefOid',
        ])
    ).trim()
    if (!/^[0-9a-f]{40}$/.test(head) || head === triage.head_sha) return null
    const head_runs =
        (await ghJson({
            gh,
            args: [
                'api',
                `repos/${triage.repo}/actions/workflows/${run.workflow_id}/runs?head_sha=${head}&per_page=20`,
                '-q',
                '[.workflow_runs[] | {status, conclusion, created_at}]',
            ],
            schema: z.array(HeadRunSchema),
        })) ?? []
    return classifyOutcome({ triage, run, pr_head: head, head_runs })
}

/** What one auto-detect pass did. */
export type DetectSummary = {
    /** Runs checked: triaged with an answer, and no outcome yet. */
    checked: number
    /** Outcomes found and appended. */
    found: OutcomeEntry[]
    /** Outcomes found but not written, with why. */
    write_errors: string[]
}

/**
 * Checks every triaged run with no outcome yet and appends what it finds
 * to the log as `source: 'auto'` entries, so they are not fetched again.
 * Reads GitHub only; never throws.
 *
 * @example
 * const { checked, found } = await detectOutcomes({ path })
 * console.error(`Checked ${checked} run(s), found ${found.length} outcome(s).`)
 */
export const detectOutcomes = async ({
    path,
    gh = realGh,
    now = () => new Date().toISOString(),
}: {
    path: string
    gh?: GhCall
    now?: () => string
}): Promise<DetectSummary> => {
    const { entries } = readTriageLog({ path })
    const known = resolveOutcomes({ entries })
    const open = latestTriages({ entries }).filter(
        (triage) => !known.has(runKey(triage))
    )
    const found: OutcomeEntry[] = []
    const write_errors: string[] = []
    for (const triage of open) {
        const outcome = await fetchOutcome({ triage, gh }).catch(() => null)
        if (outcome === null) continue
        const entry: OutcomeEntry = {
            kind: 'outcome',
            timestamp: now(),
            repo: triage.repo,
            run_id: triage.run_id,
            outcome,
            source: 'auto',
            note: null,
        }
        const wrote = appendTriageLog({ path, entry })
        if (wrote.ok) found.push(entry)
        else write_errors.push(wrote.error)
    }
    return { checked: open.length, found, write_errors }
}
