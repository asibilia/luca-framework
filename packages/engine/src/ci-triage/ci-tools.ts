import { z } from 'zod'

import { DECOY_SPECS } from './ci-tools-decoys'
import type { DecoySpec } from './ci-tools-decoys'
import { trimLog } from './log-trim'

/**
 * The 40-tool catalog of the CI triage POC (#814): 8 real tools, each a
 * read-only `gh` call (`gh pr view`, `gh run view`, `gh api` GETs), and 32
 * decoys. Tools never throw: a bad argument or a failed `gh` comes back as
 * text, like any tool result a model would read.
 */

/** The most characters a tool returns. */
export const TOOL_OUTPUT_CHARS = 20_000

/** What a decoy says. */
export const DECOY_RESULT = 'not available in this POC'

export type CiTool = {
    name: string
    description: string
    /** A JSON Schema object. */
    parameters: {
        type: 'object'
        properties: Record<string, { type: string; description: string }>
        required: string[]
    }
    real: boolean
    run: (args: Record<string, unknown>) => Promise<string>
}

const cap = (text: string): string =>
    text.length <= TOOL_OUTPUT_CHARS
        ? text
        : `${text.slice(0, TOOL_OUTPUT_CHARS - 20)}\n… (cut at ${TOOL_OUTPUT_CHARS} chars)`

/** Runs a read-only `gh` command; its stdout, or why it failed. */
export const gh = async (args: string[]): Promise<string> => {
    try {
        const proc = await Bun.$`gh ${args}`.quiet().nothrow()
        const out = proc.stdout.toString()
        if (proc.exitCode === 0) return out
        return `gh failed (exit ${proc.exitCode}): ${proc.stderr.toString().slice(0, 500)}`
    } catch (error) {
        return `gh failed: ${String(error)}`
    }
}

const Repo = z.string().regex(/^[^/\s]+\/[^/\s]+$/)
const Num = z.coerce.number().int().positive()
const Text = z.string().min(1)

const RepoProp = {
    type: 'string',
    description: 'The repository, as owner/name.',
}
const PrProp = { type: 'integer', description: 'The pull request number.' }
const RunProp = {
    type: 'integer',
    description: 'The GitHub Actions workflow run id.',
}

/** A real tool whose args are checked by `schema` before `run` sees them. */
const realTool = <S extends z.ZodType>({
    name,
    description,
    properties,
    schema,
    run,
}: {
    name: string
    description: string
    properties: Record<string, { type: string; description: string }>
    schema: S
    run: (args: z.infer<S>) => Promise<string>
}): CiTool => ({
    name,
    description,
    parameters: {
        type: 'object',
        properties,
        required: Object.keys(properties),
    },
    real: true,
    run: async (raw) => {
        const parsed = schema.safeParse(raw)
        if (!parsed.success) {
            return `bad arguments for ${name}: ${z.prettifyError(parsed.error)}`
        }
        return cap(await run(parsed.data))
    },
})

const prFiles = async ({
    repo,
    pr,
}: {
    repo: string
    pr: number
}): Promise<string> =>
    gh([
        'pr',
        'view',
        String(pr),
        '-R',
        repo,
        '--json',
        'files',
        '-q',
        '.files[] | "\\(.path)\\t+\\(.additions)\\t-\\(.deletions)"',
    ])

const REAL_TOOLS: CiTool[] = [
    realTool({
        name: 'get_pr',
        description:
            'Get a pull request: title, body, state, base and head branches, author, size.',
        properties: { repo: RepoProp, pr: PrProp },
        schema: z.object({ repo: Repo, pr: Num }),
        run: ({ repo, pr }) =>
            gh([
                'pr',
                'view',
                String(pr),
                '-R',
                repo,
                '--json',
                'number,title,state,baseRefName,headRefName,author,mergedAt,additions,deletions,changedFiles,body',
                '-q',
                '{number,title,state,base:.baseRefName,head:.headRefName,author:.author.login,mergedAt,additions,deletions,changedFiles,body:(.body // "" | .[0:2000])}',
            ]),
    }),
    realTool({
        name: 'list_pr_files',
        description:
            'List the files a pull request changes, with lines added and removed.',
        properties: { repo: RepoProp, pr: PrProp },
        schema: z.object({ repo: Repo, pr: Num }),
        run: prFiles,
    }),
    realTool({
        name: 'list_check_runs',
        description:
            'List the CI check runs on a commit, with status and conclusion.',
        properties: {
            repo: RepoProp,
            sha: {
                type: 'string',
                description: 'The commit SHA the checks ran on.',
            },
        },
        schema: z.object({
            repo: Repo,
            sha: z.string().regex(/^[0-9a-f]{7,40}$/),
        }),
        run: ({ repo, sha }) =>
            gh([
                'api',
                `repos/${repo}/commits/${sha}/check-runs?per_page=100`,
                '-q',
                '.check_runs[] | [.name, .status, (.conclusion // "-")] | @tsv',
            ]),
    }),
    realTool({
        name: 'list_failed_jobs',
        description:
            'List the failed jobs of a workflow run: job id, job name, and the names of its failed steps.',
        properties: { repo: RepoProp, run_id: RunProp },
        schema: z.object({ repo: Repo, run_id: Num }),
        run: ({ repo, run_id }) =>
            gh([
                'run',
                'view',
                String(run_id),
                '-R',
                repo,
                '--json',
                'jobs',
                '-q',
                '.jobs[] | select(.conclusion == "failure") | "\\(.databaseId)\\t\\(.name)\\tfailed steps: \\([.steps[] | select(.conclusion == "failure") | .name] | join(", "))"',
            ]),
    }),
    realTool({
        name: 'get_job_log',
        description:
            "Read the failed steps' log of one job of a workflow run, trimmed to the lines around its errors.",
        properties: {
            repo: RepoProp,
            run_id: RunProp,
            job_name: {
                type: 'string',
                description: 'The job name, as list_failed_jobs gives it.',
            },
        },
        schema: z.object({
            repo: Repo,
            run_id: Num,
            job_name: z.string().nullish(),
        }),
        run: async ({ repo, run_id, job_name }) => {
            const log = await gh([
                'run',
                'view',
                String(run_id),
                '-R',
                repo,
                '--log-failed',
            ])
            if (log.startsWith('gh failed')) return log
            const lines = log.split('\n')
            const mine = lines.filter(
                (line) => job_name != null && line.startsWith(`${job_name}\t`)
            )
            return trimLog({ log: (mine.length > 0 ? mine : lines).join('\n') })
        },
    }),
    realTool({
        name: 'get_test_history',
        description:
            "Recent results (last 10 runs) of the run's workflow on a branch, to see if a failure is new or flaky.",
        properties: {
            repo: RepoProp,
            run_id: RunProp,
            test_name: {
                type: 'string',
                description:
                    'The failing test (shown for context; history is per workflow).',
            },
            branch: {
                type: 'string',
                description: "The branch, usually the PR's base branch.",
            },
        },
        schema: z.object({
            repo: Repo,
            run_id: Num,
            test_name: z.string().nullish(),
            branch: Text,
        }),
        run: async ({ repo, run_id, test_name, branch }) => {
            const workflow = (
                await gh([
                    'run',
                    'view',
                    String(run_id),
                    '-R',
                    repo,
                    '--json',
                    'workflowDatabaseId',
                    '-q',
                    '.workflowDatabaseId',
                ])
            ).trim()
            if (!/^\d+$/.test(workflow)) return workflow
            const runs = await gh([
                'api',
                `repos/${repo}/actions/workflows/${workflow}/runs?branch=${encodeURIComponent(branch)}&per_page=10`,
                '-q',
                '.workflow_runs[] | [.created_at, .head_sha[0:8], .event, "attempt \\(.run_attempt)", (.conclusion // .status)] | @tsv',
            ])
            return `Last 10 runs of this workflow on ${branch}${test_name ? ` (test: ${test_name})` : ''}:\n${runs}`
        },
    }),
    realTool({
        name: 'list_run_attempts',
        description:
            'List the attempts of a workflow run, and every workflow run on the same commit, with conclusions.',
        properties: { repo: RepoProp, run_id: RunProp },
        schema: z.object({ repo: Repo, run_id: Num }),
        run: async ({ repo, run_id }) => {
            const head = (
                await gh([
                    'api',
                    `repos/${repo}/actions/runs/${run_id}`,
                    '-q',
                    '"\\(.run_attempt)\\t\\(.head_sha)"',
                ])
            ).trim()
            const [attempts = '', sha = ''] = head.split('\t')
            if (!/^\d+$/.test(attempts)) return head
            const each = await Promise.all(
                Array.from({ length: Number(attempts) }, (_, i) =>
                    gh([
                        'api',
                        `repos/${repo}/actions/runs/${run_id}/attempts/${i + 1}`,
                        '-q',
                        '"attempt \\(.run_attempt)\\t\\(.conclusion // .status)\\t\\(.updated_at)"',
                    ])
                )
            )
            const same = await gh([
                'api',
                `repos/${repo}/actions/runs?head_sha=${sha}&per_page=50`,
                '-q',
                '.workflow_runs[] | [.id, .name, "attempt \\(.run_attempt)", (.conclusion // .status), .created_at] | @tsv',
            ])
            return `Attempts of run ${run_id}:\n${each.join('')}\nAll runs on ${sha}:\n${same}`
        },
    }),
    realTool({
        name: 'list_pr_changesets',
        description:
            'List the changeset files (under .changeset/) a pull request adds or changes.',
        properties: { repo: RepoProp, pr: PrProp },
        schema: z.object({ repo: Repo, pr: Num }),
        run: async ({ repo, pr }) => {
            const files = await prFiles({ repo, pr })
            if (files.startsWith('gh failed')) return files
            const changesets = files
                .split('\n')
                .filter((line) => line.startsWith('.changeset/'))
            return changesets.length === 0
                ? 'This PR changes no files under .changeset/.'
                : changesets.join('\n')
        },
    }),
]

const decoyTool = ({
    name,
    description,
    properties,
    required,
}: DecoySpec): CiTool => ({
    name,
    description,
    parameters: { type: 'object', properties, required },
    real: false,
    run: async () => DECOY_RESULT,
})

/** All 40 tools: the 8 real ones first, then the decoys. */
export const CI_TOOLS: CiTool[] = [...REAL_TOOLS, ...DECOY_SPECS.map(decoyTool)]

/** A tool by name, or `undefined`. */
export const findTool = (name: string): CiTool | undefined =>
    CI_TOOLS.find((tool) => tool.name === name)
