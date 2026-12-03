/**
 * `luca ci-triage`: says why a PR's CI is red, and whether to rerun it or
 * fix it (#814):
 *
 *   luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>]
 *                  [--clef-model <id>] [--json]
 *
 * It finds the latest failed workflow run on the PR's head commit (or
 * takes `--run`, at that run's latest attempt) and triages it
 * (`runCiTriage`): Clairic, plain-code evidence and signals, then Clef
 * (`--clef-model`, `@cf/cloudflare/clef` by default, or
 * `@cf/cloudflare/clef-flash`) gives a two-step answer. Step 1: rerun or
 * fix, when the larger side is at or above `--cutoff` (default 0.74); step
 * 2, for a fix only: a code-or-setup hint, never a decision. One
 * gpt-oss-120b call explains a rerun or fix; below the cutoff the answer
 * is "not sure", with Clef's probabilities, the facts and the signals, for
 * a person to decide. All on Workers AI with the credentials in Luca's env
 * file (`~/.config/luca/.env`). It only reads GitHub (`gh pr view`,
 * `gh api` GETs, `gh run view`): it never reruns, comments or labels.
 *
 * Every triage that ran is appended to the CI triage log on this computer
 * (`~/.local/state/luca/ci-triage/log.jsonl`, or `LUCA_CI_TRIAGE_LOG`);
 * `luca ci-triage outcome` and `luca ci-triage report` read it back
 * (`ci-triage-log-command.ts`).
 *
 * Exits 0 with an answer (a "not sure" one too), or when CI is not red; 1
 * when the triage failed or the credentials are missing; 2 on bad
 * arguments.
 */
import { homedir } from 'node:os'

import { z } from 'zod'

import { ciTriageJson, formatTriage } from './ci-triage-output'

import {
    ClefModelSchema,
    DEFAULT_CLEF_MODEL,
    runCiTriage,
} from '../ci-triage/ci-triage'
import type { ClefModel } from '../ci-triage/ci-triage'
import { gh } from '../ci-triage/gh-tools'
import {
    appendTriageLog,
    defaultTriageLogPath,
    triageEntry,
} from '../ci-triage/triage-log'
import type { TriageEntry } from '../ci-triage/triage-log'
import type { TriageTarget } from '../ci-triage/triage-schemas'
import { DEFAULT_CUTOFF } from '../ci-triage/two-step-decide'
import { loadDecisionModelCredentials } from '../jev/decision-model-credentials'

/** `luca ci-triage`'s usage line. */
export const CI_TRIAGE_USAGE =
    'Usage: luca ci-triage <pr-url | owner/repo#N> [--run <id>] [--cutoff <n>] [--clef-model @cf/cloudflare/clef | @cf/cloudflare/clef-flash] [--json]'

/** What `luca ci-triage`'s arguments ask for. */
export type CiTriageArgs = {
    repo: string
    pr: number
    run_id: number | null
    /** The larger of Clef's rerun and fix probabilities at or above this decides; below is "not sure". */
    cutoff: number
    clef_model: ClefModel
    json: boolean
}

const PR_URL =
    /^https?:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)(?:[/?#].*)?$/
const PR_REF = /^([^/\s#]+\/[^/\s#]+)#(\d+)$/
const RunIdSchema = z.coerce.number().int().positive()
const CutoffSchema = z.coerce.number().gt(0).lte(1)

/**
 * `--name <value>` or `--name=<value>` at `argv[i]`: the value and the
 * index of the last argument it used, or `null` when `argv[i]` is not that
 * flag. Pure.
 *
 * @example
 * flagValue({ argv: ['--run', '345'], i: 0, name: '--run' }) // { value: '345', next: 1 }
 * flagValue({ argv: ['--run=345'], i: 0, name: '--run' }) // { value: '345', next: 0 }
 */
export const flagValue = ({
    argv,
    i,
    name,
}: {
    argv: string[]
    i: number
    name: string
}): { value: string | undefined; next: number } | null => {
    const arg = argv[i] ?? ''
    if (arg === name) return { value: argv[i + 1], next: i + 1 }
    return arg.startsWith(`${name}=`)
        ? { value: arg.slice(name.length + 1), next: i }
        : null
}

/**
 * The PR and flags `luca ci-triage`'s arguments name, or `null` for bad
 * ones: no PR or two, a PR in neither form, `--run` without a whole
 * number, `--cutoff` outside (0, 1], `--clef-model` not a Clef model, a
 * flag given twice, or an unknown flag. Pure.
 *
 * @example
 * parseCiTriageArgs({ argv: ['https://github.com/o/r/pull/12'] })
 * // { repo: 'o/r', pr: 12, run_id: null, cutoff: 0.74, clef_model: '@cf/cloudflare/clef', json: false }
 * parseCiTriageArgs({ argv: ['o/r#12', '--run', '345', '--cutoff', '0.8', '--json'] })
 * // { repo: 'o/r', pr: 12, run_id: 345, cutoff: 0.8, clef_model: '@cf/cloudflare/clef', json: true }
 * parseCiTriageArgs({ argv: ['12'] }) // null
 */
export const parseCiTriageArgs = ({
    argv,
}: {
    argv: string[]
}): CiTriageArgs | null => {
    let target: { repo: string; pr: number } | null = null
    let run_id: number | null = null
    let cutoff: number | null = null
    let clef_model: ClefModel | null = null
    let json = false
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i] ?? ''
        if (arg === '--json') {
            json = true
            continue
        }
        const run = flagValue({ argv, i, name: '--run' })
        if (run !== null) {
            const parsed = RunIdSchema.safeParse(run.value)
            if (!parsed.success || run_id !== null) return null
            run_id = parsed.data
            i = run.next
            continue
        }
        const bar = flagValue({ argv, i, name: '--cutoff' })
        if (bar !== null) {
            const parsed = CutoffSchema.safeParse(bar.value)
            if (!parsed.success || cutoff !== null) return null
            cutoff = parsed.data
            i = bar.next
            continue
        }
        const model = flagValue({ argv, i, name: '--clef-model' })
        if (model !== null) {
            const parsed = ClefModelSchema.safeParse(model.value)
            if (!parsed.success || clef_model !== null) return null
            clef_model = parsed.data
            i = model.next
            continue
        }
        const match = PR_URL.exec(arg) ?? PR_REF.exec(arg)
        if (match === null || target !== null) return null
        target = { repo: match[1] ?? '', pr: Number(match[2]) }
    }
    return target === null
        ? null
        : {
              ...target,
              run_id,
              cutoff: cutoff ?? DEFAULT_CUTOFF,
              clef_model: clef_model ?? DEFAULT_CLEF_MODEL,
              json,
          }
}

/** The run to triage: its commit, attempt and event. */
type RedRun = Omit<TriageTarget, 'id' | 'repo' | 'pr'>

/**
 * A run row:
 * `id<TAB>sha<TAB>attempt<TAB>event<TAB>conclusion<TAB>created<TAB>branch`.
 */
const RUN_ROW =
    '[.id, .head_sha, .run_attempt, .event, (.conclusion // .status), .created_at, (.head_branch // "")] | @tsv'

const readRow = (
    line: string
): { run: RedRun; conclusion: string; branch: string } | null => {
    const [
        id = '',
        sha = '',
        attempt = '',
        event = '',
        conclusion = '',
        ,
        branch = '',
    ] = line.trim().split('\t')
    if (!/^\d+$/.test(id) || !/^[0-9a-f]{40}$/.test(sha)) return null
    return {
        run: {
            run_id: Number(id),
            sha,
            attempt: Number(attempt) || 1,
            event: event.startsWith('pull_request') ? 'pull_request' : 'push',
        },
        conclusion,
        branch,
    }
}

/**
 * Why a `--run` doesn't belong to the PR, or `null` when it does: its
 * commit is the PR's head, or it ran on the PR's head branch. Pure.
 *
 * @example
 * runNotOnPrNote({ repo: 'o/r', pr: 12, run_id: 345, run_sha: OLD, run_branch: 'fix', head_sha: HEAD, head_branch: 'fix' }) // null
 * runNotOnPrNote({ repo: 'o/r', pr: 12, run_id: 345, run_sha: OLD, run_branch: 'main', head_sha: HEAD, head_branch: 'fix' })
 * // "Run 345 is not on o/r#12: it ran 0123abcd on main, the PR's head is 89abcdef on fix."
 */
export const runNotOnPrNote = ({
    repo,
    pr,
    run_id,
    run_sha,
    run_branch,
    head_sha,
    head_branch,
}: {
    repo: string
    pr: number
    run_id: number
    run_sha: string
    run_branch: string
    head_sha: string
    head_branch: string
}): string | null =>
    run_sha === head_sha || (run_branch !== '' && run_branch === head_branch)
        ? null
        : `Run ${run_id} is not on ${repo}#${pr}: it ran ${run_sha.slice(0, 8)} on ${run_branch || 'an unknown branch'}, the PR's head is ${head_sha.slice(0, 8)} on ${head_branch}.`

/** What `findRedRun` reads with: `gh` with its arguments, as text. */
export type GhCall = (args: string[]) => Promise<string>

/**
 * The run to triage: `run_id` as it is now, when it ran on the PR's head
 * commit or head branch, or else the newest failed run on the PR's head
 * commit. `null` with a note when there is none, or when `run_id` belongs
 * to another commit and branch.
 */
export const findRedRun = async ({
    repo,
    pr,
    run_id,
    run_gh,
}: {
    repo: string
    pr: number
    run_id: number | null
    run_gh: GhCall
}): Promise<{ run: RedRun | null; note: string }> => {
    const [head = '', head_branch = ''] = (
        await run_gh([
            'pr',
            'view',
            String(pr),
            '-R',
            repo,
            '--json',
            'headRefOid,headRefName',
            '-q',
            '[.headRefOid, .headRefName] | @tsv',
        ])
    )
        .trim()
        .split('\t')
    if (!/^[0-9a-f]{40}$/.test(head))
        return { run: null, note: `Could not read ${repo}#${pr}: ${head}` }
    if (run_id !== null) {
        const row = readRow(
            await run_gh([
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
        const elsewhere = runNotOnPrNote({
            repo,
            pr,
            run_id,
            run_sha: row.run.sha,
            run_branch: row.branch,
            head_sha: head,
            head_branch,
        })
        if (elsewhere !== null) return { run: null, note: elsewhere }
        if (row.conclusion !== 'failure')
            return {
                run: null,
                note: `CI is not red: run ${run_id} is ${row.conclusion}.`,
            }
        return { run: row.run, note: '' }
    }
    const rows = (
        await run_gh([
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

/** What `luca ci-triage` reaches outside itself; tests swap these. */
export type CiTriageDeps = {
    loadCredentials: typeof loadDecisionModelCredentials
    findRedRun: (args: {
        repo: string
        pr: number
        run_id: number | null
    }) => ReturnType<typeof findRedRun>
    runTriage: typeof runCiTriage
    /** Appends one entry to the CI triage log; never throws. */
    appendLog: typeof appendTriageLog
    /** The CI triage log's path. */
    log_path: string
    now: () => string
}

/** The real ones: Luca's env file, `gh`, Workers AI, and the real log. */
const realDeps = (): CiTriageDeps => ({
    loadCredentials: loadDecisionModelCredentials,
    findRedRun: (args) => findRedRun({ ...args, run_gh: gh }),
    runTriage: runCiTriage,
    appendLog: appendTriageLog,
    log_path: defaultTriageLogPath({ env: process.env, home_dir: homedir() }),
    now: () => new Date().toISOString(),
})

/**
 * Appends a triage to the CI triage log. A failed write never changes the
 * exit code or stdout: it prints one warning to stderr.
 */
const logTriage = ({
    deps,
    entry,
}: {
    deps: CiTriageDeps
    entry: TriageEntry
}): void => {
    let error: string | null
    try {
        const wrote = deps.appendLog({ path: deps.log_path, entry })
        error = wrote.ok ? null : wrote.error
    } catch (caught) {
        error = String(caught)
    }
    if (error !== null)
        console.error(
            `Warning: could not write the CI triage log (${deps.log_path}): ${error}`
        )
}

/**
 * Runs `luca ci-triage` with `argv` (the arguments after `ci-triage`) and
 * returns its exit code. Every triage that ran (a red run was found) is
 * appended to the CI triage log, answered or failed.
 *
 * @example
 * await ciTriageCommand({ argv: ['o/r#12', '--json'] }) // 0
 */
export const ciTriageCommand = async ({
    argv,
    deps: given = {},
}: {
    argv: string[]
    deps?: Partial<CiTriageDeps>
}): Promise<number> => {
    const deps: CiTriageDeps = { ...realDeps(), ...given }
    const args = parseCiTriageArgs({ argv })
    if (args === null) {
        console.error(CI_TRIAGE_USAGE)
        return 2
    }
    const credentials = await deps.loadCredentials({
        env: process.env,
        home: homedir(),
    })
    if (!credentials.ok) {
        console.error(
            `luca ci-triage needs ${credentials.missing.join(', ')} in Luca's env file (~/.config/luca/.env).`
        )
        return 1
    }
    const { run, note } = await deps.findRedRun(args)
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
    const result = await deps.runTriage({
        credentials: {
            account_id: credentials.account_id,
            api_token: credentials.api_token,
        },
        kase: target,
        cutoff: args.cutoff,
        clef_model: args.clef_model,
    })
    logTriage({
        deps,
        entry: triageEntry({
            target,
            result,
            cutoff: args.cutoff,
            clef_model: args.clef_model,
            timestamp: deps.now(),
        }),
    })
    console.log(
        args.json
            ? JSON.stringify(
                  ciTriageJson({
                      target,
                      result,
                      cutoff: args.cutoff,
                      clef_model: args.clef_model,
                  }),
                  null,
                  2
              )
            : formatTriage({ target, result })
    )
    return result.answer === null ? 1 : 0
}
