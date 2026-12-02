/**
 * `luca ci-triage outcome` and `luca ci-triage report` (#814): write down
 * what happened to a triaged run, and read the CI triage log back to tune
 * the cutoff.
 *
 *   luca ci-triage outcome <run-id> <outcome> [--repo owner/repo] [--note <text>]
 *   luca ci-triage report [--json] [--no-detect]
 *
 * The log stays on this computer (`~/.local/state/luca/ci-triage/log.jsonl`,
 * or `LUCA_CI_TRIAGE_LOG`). `report` first looks for outcomes on GitHub,
 * read-only, unless `--no-detect`.
 *
 * Both exit 0 when done, 1 when they could not (an unknown run with no
 * `--repo`, a failed write), and 2 on bad arguments.
 */
import { homedir } from 'node:os'

import { z } from 'zod'

import { flagValue } from './ci-triage-command'
import { formatTriageReport } from './ci-triage-report-output'

import {
    appendTriageLog,
    defaultTriageLogPath,
    OutcomeSchema,
    readTriageLog,
} from '../ci-triage/triage-log'
import type { Outcome } from '../ci-triage/triage-log'
import { detectOutcomes } from '../ci-triage/triage-outcome'
import type { DetectSummary, GhCall } from '../ci-triage/triage-outcome'
import { triageReport } from '../ci-triage/triage-report'
import { DEFAULT_CUTOFF } from '../ci-triage/two-step-decide'

/** `luca ci-triage outcome`'s usage line. */
export const CI_TRIAGE_OUTCOME_USAGE =
    'Usage: luca ci-triage outcome <run-id> <rerun-passed | rerun-failed | fixed | unknown> [--repo owner/repo] [--note <text>]'

/** `luca ci-triage report`'s usage line. */
export const CI_TRIAGE_REPORT_USAGE =
    'Usage: luca ci-triage report [--json] [--no-detect]'

/** What the log commands read and write; tests point it at a temp file. */
export type CiTriageLogDeps = {
    log_path: string
    gh?: GhCall
    now?: () => string
}

/** The real log, from the env and the home folder. */
const realDeps = (): CiTriageLogDeps => ({
    log_path: defaultTriageLogPath({ env: process.env, home_dir: homedir() }),
})

const RunIdSchema = z.coerce.number().int().positive()
const RepoSchema = z.string().regex(/^[^/\s]+\/[^/\s]+$/)

/** What `luca ci-triage outcome`'s arguments ask for. */
export type OutcomeArgs = {
    run_id: number
    outcome: Outcome
    repo: string | null
    note: string | null
}

/**
 * `luca ci-triage outcome`'s arguments (after `outcome`), or `null` for
 * bad ones: not exactly a run id and an outcome, a bad `--repo`, an empty
 * `--note`, a flag given twice, or an unknown flag. Pure.
 *
 * @example
 * parseOutcomeArgs({ argv: ['345', 'fixed', '--repo', 'o/r'] })
 * // { run_id: 345, outcome: 'fixed', repo: 'o/r', note: null }
 * parseOutcomeArgs({ argv: ['345', 'green'] }) // null
 */
export const parseOutcomeArgs = ({
    argv,
}: {
    argv: string[]
}): OutcomeArgs | null => {
    const positional: string[] = []
    let repo: string | null = null
    let note: string | null = null
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i] ?? ''
        const repoFlag = flagValue({ argv, i, name: '--repo' })
        if (repoFlag !== null) {
            const parsed = RepoSchema.safeParse(repoFlag.value)
            if (!parsed.success || repo !== null) return null
            repo = parsed.data
            i = repoFlag.next
            continue
        }
        const noteFlag = flagValue({ argv, i, name: '--note' })
        if (noteFlag !== null) {
            const value = noteFlag.value?.trim() ?? ''
            if (value === '' || note !== null) return null
            note = value
            i = noteFlag.next
            continue
        }
        if (arg.startsWith('--')) return null
        positional.push(arg)
    }
    if (positional.length !== 2) return null
    const run_id = RunIdSchema.safeParse(positional[0])
    const outcome = OutcomeSchema.safeParse(positional[1])
    if (!run_id.success || !outcome.success) return null
    return { run_id: run_id.data, outcome: outcome.data, repo, note }
}

/** What `luca ci-triage report`'s arguments ask for. */
export type ReportArgs = { json: boolean; detect: boolean }

/**
 * `luca ci-triage report`'s arguments (after `report`), or `null` for an
 * unknown one or a repeated flag. Pure.
 *
 * @example
 * parseReportArgs({ argv: ['--json', '--no-detect'] }) // { json: true, detect: false }
 * parseReportArgs({ argv: ['--all'] }) // null
 */
export const parseReportArgs = ({
    argv,
}: {
    argv: string[]
}): ReportArgs | null => {
    const seen = new Set(argv)
    if (seen.size !== argv.length) return null
    if (argv.some((arg) => arg !== '--json' && arg !== '--no-detect'))
        return null
    return { json: seen.has('--json'), detect: !seen.has('--no-detect') }
}

/**
 * Runs `luca ci-triage outcome` with `argv` (after `outcome`): appends a
 * manual outcome. Without `--repo`, the repo is the one the log's latest
 * triage of that run names. Returns the exit code.
 *
 * @example
 * await ciTriageOutcomeCommand({ argv: ['345', 'rerun-passed'] }) // 0
 */
export const ciTriageOutcomeCommand = async ({
    argv,
    deps = realDeps(),
}: {
    argv: string[]
    deps?: CiTriageLogDeps
}): Promise<number> => {
    const args = parseOutcomeArgs({ argv })
    if (args === null) {
        console.error(CI_TRIAGE_OUTCOME_USAGE)
        return 2
    }
    const repo =
        args.repo ??
        readTriageLog({ path: deps.log_path })
            .entries.filter(
                (entry) =>
                    entry.kind === 'triage' && entry.run_id === args.run_id
            )
            .at(-1)?.repo ??
        null
    if (repo === null) {
        console.error(
            `Run ${args.run_id} is not in the CI triage log (${deps.log_path}). Name its repo with --repo owner/repo.`
        )
        return 1
    }
    const wrote = appendTriageLog({
        path: deps.log_path,
        entry: {
            kind: 'outcome',
            timestamp: (deps.now ?? (() => new Date().toISOString()))(),
            repo,
            run_id: args.run_id,
            outcome: args.outcome,
            source: 'manual',
            note: args.note,
        },
    })
    if (!wrote.ok) {
        console.error(`Could not write the CI triage log: ${wrote.error}`)
        return 1
    }
    console.log(`Logged ${args.outcome} for ${repo} run ${args.run_id}.`)
    return 0
}

/**
 * Runs `luca ci-triage report` with `argv` (after `report`): auto-detects
 * outcomes (unless `--no-detect`), then prints the report, as text or
 * `--json`. Detect notes go to stderr, so `--json`'s stdout stays JSON.
 *
 * @example
 * await ciTriageReportCommand({ argv: ['--json'] }) // 0
 */
export const ciTriageReportCommand = async ({
    argv,
    deps = realDeps(),
}: {
    argv: string[]
    deps?: CiTriageLogDeps
}): Promise<number> => {
    const args = parseReportArgs({ argv })
    if (args === null) {
        console.error(CI_TRIAGE_REPORT_USAGE)
        return 2
    }
    let detected: DetectSummary | null = null
    if (args.detect) {
        detected = await detectOutcomes({
            path: deps.log_path,
            gh: deps.gh,
            now: deps.now,
        })
        console.error(
            `Looked on GitHub for ${detected.checked} pending run(s): found ${detected.found.length} outcome(s).`
        )
        for (const error of detected.write_errors)
            console.error(`Could not write an outcome to the log: ${error}`)
    }
    const { entries, skipped } = readTriageLog({ path: deps.log_path })
    const report = triageReport({ entries, skipped, cutoff: DEFAULT_CUTOFF })
    console.log(
        args.json
            ? JSON.stringify(
                  {
                      log_path: deps.log_path,
                      detected:
                          detected === null
                              ? null
                              : {
                                    checked: detected.checked,
                                    found: detected.found.length,
                                },
                      ...report,
                  },
                  null,
                  2
              )
            : formatTriageReport({ report, log_path: deps.log_path })
    )
    return 0
}
