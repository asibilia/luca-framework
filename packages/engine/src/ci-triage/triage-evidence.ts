import { z } from 'zod'

import { commitFiles, findGhTool, gh } from './gh-tools'
import { trimLog } from './log-trim'
import type { RunEvent } from './triage-schemas'

/**
 * The evidence `luca ci-triage` (#814) always gathers, in plain code and in
 * parallel, with no tool picking: the PR, the changed files (the PR's, or
 * the commit's for a push run), the attempt's failed jobs and each one's
 * trimmed log, the run's attempts up to this one, the workflow's history
 * on the base branch before this run, and the changesets. Read-only `gh`.
 */

/** The inputs every call takes. */
export type EvidenceInputs = {
    repo: string
    pr: number
    sha: string
    run_id: number
    attempt: number
    event: RunEvent
    /** The base branch to read history on when `get_pr` does not say. */
    branch: string
}

export type FailedJob = { id: string; name: string; failed_steps: string }

export type Evidence = {
    pr_title: string | null
    base_branch: string
    changed_files: string[]
    /** Where `changed_files` came from. */
    changed_files_from: 'pr' | 'commit'
    changesets: string[]
    failed_jobs: FailedJob[]
    /** Each failed job's trimmed log, by job name (`all jobs` when none listed). */
    logs: Record<string, string>
    run_attempts: string
    test_history: string
    /** Every tool's raw text, for the trace. */
    outputs: Record<string, string>
}

const PrSchema = z.object({
    title: z.string().nullish(),
    base: z.string().nullish(),
})

/** `get_pr`'s JSON: title and base branch, or nulls. Pure. */
const readPr = (
    text: string
): { title: string | null; base: string | null } => {
    try {
        const parsed = PrSchema.safeParse(JSON.parse(text))
        return parsed.success
            ? {
                  title: parsed.data.title ?? null,
                  base: parsed.data.base ?? null,
              }
            : { title: null, base: null }
    } catch {
        return { title: null, base: null }
    }
}

/** The paths of `path<TAB>+n<TAB>-n` lines. Pure. */
export const filePaths = (text: string): string[] =>
    text.startsWith('gh failed')
        ? []
        : text
              .split('\n')
              .map((line) => line.split('\t')[0]?.trim() ?? '')
              .filter((path) => path !== '')

/** `id<TAB>name<TAB>failed steps: …` lines. Pure. */
export const failedJobs = (text: string): FailedJob[] =>
    text
        .split('\n')
        .map((line) => line.split('\t'))
        .filter((cols) => /^\d+$/.test(cols[0] ?? '') && (cols[1] ?? '') !== '')
        .map(([id = '', name = '', steps = '']) => ({
            id,
            name,
            failed_steps: steps.replace(/^failed steps: /, ''),
        }))

/** A real tool's text; a missing tool says so. */
const runTool = async (
    name: string,
    args: Record<string, unknown>
): Promise<string> => {
    const tool = findGhTool(name)
    return tool === undefined ? `no tool ${name}` : tool.run(args)
}

/**
 * Gathers the evidence. Never throws: a failed `gh` call is its text.
 * The attempt's `--log-failed` log is downloaded once and split by job.
 *
 * @example
 * const evidence = await gatherEvidence({ inputs: { repo, pr, sha, run_id, attempt: 1, event: 'push', branch: 'main' } })
 * console.log(evidence.failed_jobs, Object.keys(evidence.logs))
 */
export const gatherEvidence = async ({
    inputs,
}: {
    inputs: EvidenceInputs
}): Promise<Evidence> => {
    const { repo, pr, sha, run_id, attempt, event } = inputs
    const args = { repo, pr, sha, run_id, attempt }
    const outputs: Record<string, string> = {}
    const prStep = async () => {
        outputs.get_pr = await runTool('get_pr', args)
        const read = readPr(outputs.get_pr)
        const base_branch = read.base ?? inputs.branch
        outputs.get_test_history = await runTool('get_test_history', {
            ...args,
            branch: base_branch,
        })
        return { title: read.title, base_branch }
    }
    const filesStep = async () => {
        if (event === 'push') {
            outputs.list_commit_files = await commitFiles({ repo, sha })
            return outputs.list_commit_files
        }
        const [files, changesets] = await Promise.all([
            runTool('list_pr_files', args),
            runTool('list_pr_changesets', args),
        ])
        outputs.list_pr_files = files
        outputs.list_pr_changesets = changesets
        return files
    }
    const jobsStep = async () => {
        const [jobsText, log] = await Promise.all([
            runTool('list_failed_jobs', args),
            gh([
                'run',
                'view',
                String(run_id),
                '-R',
                repo,
                '--attempt',
                String(attempt),
                '--log-failed',
            ]),
        ])
        outputs.list_failed_jobs = jobsText
        const jobs = failedJobs(jobsText)
        if (log.startsWith('gh failed')) {
            return { jobs, logs: { [jobs[0]?.name ?? 'all jobs']: log } }
        }
        const lines = log.split('\n')
        const logs: Record<string, string> = {}
        for (const job of jobs) {
            const mine = lines.filter((line) =>
                line.startsWith(`${job.name}\t`)
            )
            if (mine.length > 0)
                logs[job.name] = trimLog({ log: mine.join('\n') })
        }
        if (Object.keys(logs).length === 0) logs['all jobs'] = trimLog({ log })
        return { jobs, logs }
    }
    const attemptsStep = async () => {
        outputs.list_run_attempts = await runTool('list_run_attempts', args)
    }
    const [prRead, filesText, jobRead] = await Promise.all([
        prStep(),
        filesStep(),
        jobsStep(),
        attemptsStep(),
    ])
    const changed_files = filePaths(filesText)
    return {
        pr_title: prRead.title,
        base_branch: prRead.base_branch,
        changed_files,
        changed_files_from: event === 'push' ? 'commit' : 'pr',
        changesets: changed_files.filter((path) =>
            path.startsWith('.changeset/')
        ),
        failed_jobs: jobRead.jobs,
        logs: jobRead.logs,
        run_attempts: outputs.list_run_attempts ?? '',
        test_history: outputs.get_test_history ?? '',
        outputs,
    }
}
