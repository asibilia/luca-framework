/**
 * `luca ci-triage`: says why a PR's CI is red, and whether to rerun it,
 * fix the code, or fix the CI setup (#814, a proof of concept):
 *
 *   luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--json]
 *
 * It finds the latest failed workflow run on the PR's head commit (or
 * takes `--run`, at that run's latest attempt) and runs the `system_one_v2`
 * pipeline on it: Clairic, plain-code evidence and signals, and one
 * gpt-oss-120b call, all on Workers AI with the credentials in Luca's env
 * file (`~/.config/luca/.env`). It only reads GitHub (`gh pr view`,
 * `gh api` GETs, `gh run view`): it never reruns, comments or labels.
 *
 * Exits 0 with an answer, or when CI is not red; 1 when the triage failed
 * or the credentials are missing; 2 on bad arguments.
 */
import { homedir } from 'node:os'

import { z } from 'zod'

import { gh } from '../ci-triage/ci-tools'
import { runSystemOneV2 } from '../ci-triage/system-one-v2-triage'
import type { RunMetrics, TriageTarget } from '../ci-triage/triage-schemas'
import { loadDecisionModelCredentials } from '../jev/decision-model-credentials'

/** `luca ci-triage`'s usage line. */
export const CI_TRIAGE_USAGE =
    'Usage: luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--json]'

/** What `luca ci-triage`'s arguments ask for. */
export type CiTriageArgs = {
    repo: string
    pr: number
    run_id: number | null
    json: boolean
}

const PR_URL =
    /^https?:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)(?:[/?#].*)?$/
const PR_REF = /^([^/\s#]+\/[^/\s#]+)#(\d+)$/
const RunIdSchema = z.coerce.number().int().positive()

/**
 * The PR and flags `luca ci-triage`'s arguments name, or `null` for bad
 * ones: no PR or two, a PR in neither form, `--run` without a whole
 * number, or an unknown flag. Pure.
 *
 * @example
 * parseCiTriageArgs({ argv: ['https://github.com/o/r/pull/12'] }) // { repo: 'o/r', pr: 12, run_id: null, json: false }
 * parseCiTriageArgs({ argv: ['o/r#12', '--run', '345', '--json'] }) // { repo: 'o/r', pr: 12, run_id: 345, json: true }
 * parseCiTriageArgs({ argv: ['12'] }) // null
 */
export const parseCiTriageArgs = ({
    argv,
}: {
    argv: string[]
}): CiTriageArgs | null => {
    let target: { repo: string; pr: number } | null = null
    let run_id: number | null = null
    let json = false
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i] ?? ''
        if (arg === '--json') {
            json = true
            continue
        }
        const inline = /^--run=(.*)$/.exec(arg)
        if (inline !== null || arg === '--run') {
            const value = inline !== null ? inline[1] : argv[++i]
            const parsed = RunIdSchema.safeParse(value)
            if (!parsed.success || run_id !== null) return null
            run_id = parsed.data
            continue
        }
        const match = PR_URL.exec(arg) ?? PR_REF.exec(arg)
        if (match === null || target !== null) return null
        target = { repo: match[1] ?? '', pr: Number(match[2]) }
    }
    return target === null ? null : { ...target, run_id, json }
}

/** The run to triage: its commit, attempt and event. */
type RedRun = Omit<TriageTarget, 'id' | 'repo' | 'pr'>

/** A run row: `id<TAB>sha<TAB>attempt<TAB>event<TAB>conclusion<TAB>created`. */
const RUN_ROW =
    '[.id, .head_sha, .run_attempt, .event, (.conclusion // .status), .created_at] | @tsv'

const readRow = (line: string): { run: RedRun; conclusion: string } | null => {
    const [id = '', sha = '', attempt = '', event = '', conclusion = ''] = line
        .trim()
        .split('\t')
    if (!/^\d+$/.test(id) || !/^[0-9a-f]{40}$/.test(sha)) return null
    return {
        run: {
            run_id: Number(id),
            sha,
            attempt: Number(attempt) || 1,
            event: event.startsWith('pull_request') ? 'pull_request' : 'push',
        },
        conclusion,
    }
}

/**
 * The run to triage: `run_id` as it is now, or the newest failed run on
 * the PR's head commit. `null` with a note when there is none.
 */
const findRedRun = async ({
    repo,
    pr,
    run_id,
}: {
    repo: string
    pr: number
    run_id: number | null
}): Promise<{ run: RedRun | null; note: string }> => {
    if (run_id !== null) {
        const row = readRow(
            await gh([
                'api',
                `repos/${repo}/actions/runs/${run_id}`,
                '-q',
                RUN_ROW,
            ])
        )
        if (row === null)
            return {
                run: null,
                note: `Run ${run_id} was not found on ${repo}.`,
            }
        if (row.conclusion !== 'failure')
            return {
                run: null,
                note: `CI is not red: run ${run_id} is ${row.conclusion}.`,
            }
        return { run: row.run, note: '' }
    }
    const head = (
        await gh([
            'pr',
            'view',
            String(pr),
            '-R',
            repo,
            '--json',
            'headRefOid',
            '-q',
            '.headRefOid',
        ])
    ).trim()
    if (!/^[0-9a-f]{40}$/.test(head))
        return { run: null, note: `Could not read ${repo}#${pr}: ${head}` }
    const rows = (
        await gh([
            'api',
            `repos/${repo}/actions/runs?head_sha=${head}&per_page=50`,
            '-q',
            `.workflow_runs | sort_by(.created_at) | reverse | .[] | ${RUN_ROW}`,
        ])
    )
        .split('\n')
        .map(readRow)
    const red = rows.find((row) => row?.conclusion === 'failure') ?? null
    return red === null
        ? {
              run: null,
              note: `CI is not red on ${repo}#${pr}: no failed run on its head ${head.slice(0, 8)}.`,
          }
        : { run: red.run, note: '' }
}

/** The answer, the signals and the cost, for a person. Pure. */
export const formatTriage = ({
    target,
    metrics,
}: {
    target: TriageTarget
    metrics: RunMetrics
}): string => {
    const head = `${target.repo}#${target.pr}, run ${target.run_id} (attempt ${target.attempt}, ${target.event}) at ${target.sha.slice(0, 8)}`
    const cost = `${(metrics.ms / 1000).toFixed(1)} s, $${metrics.cost_usd.toFixed(4)}, ${metrics.llm_calls} LLM call(s)`
    if (metrics.answer === null)
        return `${head}\nTriage failed: ${metrics.error ?? 'no answer'}\n${cost}`
    return [
        head,
        `Verdict: ${metrics.answer.verdict}`,
        `Cause: ${metrics.answer.cause}`,
        'Evidence:',
        ...metrics.answer.evidence.map((line) => `  - ${line}`),
        `Signals: ${JSON.stringify(metrics.trace?.signals ?? null, null, 2)}`,
        `Cost: ${cost}`,
    ].join('\n')
}

/**
 * Runs `luca ci-triage` with `argv` (the arguments after `ci-triage`) and
 * returns its exit code.
 */
export const ciTriageCommand = async ({
    argv,
}: {
    argv: string[]
}): Promise<number> => {
    const args = parseCiTriageArgs({ argv })
    if (args === null) {
        console.error(CI_TRIAGE_USAGE)
        return 2
    }
    const credentials = await loadDecisionModelCredentials({
        env: process.env,
        home: homedir(),
    })
    if (!credentials.ok) {
        console.error(
            `luca ci-triage needs ${credentials.missing.join(', ')} in Luca's env file (~/.config/luca/.env).`
        )
        return 1
    }
    const { run, note } = await findRedRun(args)
    if (run === null) {
        console.log(note)
        return note.startsWith('CI is not red') ? 0 : 1
    }
    const target: TriageTarget = {
        id: `${args.repo}#${args.pr}`,
        repo: args.repo,
        pr: args.pr,
        ...run,
    }
    const metrics = await runSystemOneV2({
        credentials: {
            account_id: credentials.account_id,
            api_token: credentials.api_token,
        },
        kase: target,
        clef_check: false,
    })
    if (args.json) {
        console.log(
            JSON.stringify(
                {
                    run: target,
                    answer: metrics.answer,
                    error: metrics.error,
                    signals: metrics.trace?.signals ?? null,
                    ms: metrics.ms,
                    llm_calls: metrics.llm_calls,
                    cost_usd: metrics.cost_usd,
                },
                null,
                2
            )
        )
    } else {
        console.log(formatTriage({ target, metrics }))
    }
    return metrics.answer === null ? 1 : 0
}
