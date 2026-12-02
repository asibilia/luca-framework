import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { z } from 'zod'

import { DecisionSchema, FixHintSchema } from './triage-schemas'
import type { CiTriageResult, TriageTarget } from './triage-schemas'

/**
 * The CI triage log (#814): one JSON line per `luca ci-triage` run (a
 * `triage` entry) and one per known outcome of a triaged run (an `outcome`
 * entry, written by hand with `luca ci-triage outcome` or found by
 * `luca ci-triage report`'s auto-detect). It stays on this computer, at
 * `~/.local/state/luca/ci-triage/log.jsonl` (`LUCA_CI_TRIAGE_LOG`
 * overrides it), and is read to tune the cutoff.
 */

/** `<owner>/<name>`. */
const RepoSchema = z.string().regex(/^[^/\s]+\/[^/\s]+$/)

/** One triage that ran: what Clef said, or `decision: null` when it failed. */
export const TriageEntrySchema = z.object({
    kind: z.literal('triage'),
    timestamp: z.string().min(1),
    repo: RepoSchema,
    pr: z.number().int().nonnegative(),
    run_id: z.number().int().positive(),
    attempt: z.number().int().positive(),
    head_sha: z.string().regex(/^[0-9a-f]{40}$/),
    decision: DecisionSchema.nullable(),
    confidence: z.number().nullable(),
    p_rerun: z.number().nullable(),
    p_fix: z.number().nullable(),
    hint: FixHintSchema.nullable(),
    cutoff: z.number(),
    clef_model: z.string(),
    decided_by: z.literal('clef').nullable(),
    error: z.string().nullable(),
})

export type TriageEntry = z.infer<typeof TriageEntrySchema>

/**
 * What happened to a triaged run. `rerun-passed`: a rerun of the same
 * commit went green (rerun was right). `rerun-failed`: a rerun of the same
 * commit failed again (fix was right). `fixed`: a new commit went green
 * (fix was right). `unknown`: not scored.
 */
export const OutcomeSchema = z.enum([
    'rerun-passed',
    'rerun-failed',
    'fixed',
    'unknown',
])

export type Outcome = z.infer<typeof OutcomeSchema>

/** One outcome of a triaged run, by hand (`manual`) or found (`auto`). */
export const OutcomeEntrySchema = z.object({
    kind: z.literal('outcome'),
    timestamp: z.string().min(1),
    repo: RepoSchema,
    run_id: z.number().int().positive(),
    outcome: OutcomeSchema,
    source: z.enum(['manual', 'auto']),
    note: z.string().nullable().default(null),
})

export type OutcomeEntry = z.infer<typeof OutcomeEntrySchema>

/** Any line of the log. */
export const TriageLogEntrySchema = z.discriminatedUnion('kind', [
    TriageEntrySchema,
    OutcomeEntrySchema,
])

export type TriageLogEntry = z.infer<typeof TriageLogEntrySchema>

/** The log's entries in file order, and how many lines did not parse. */
export type TriageLog = {
    entries: TriageLogEntry[]
    skipped: number
}

/**
 * Where the log lives: `LUCA_CI_TRIAGE_LOG` (a full file path) when set,
 * else `<home_dir>/.local/state/luca/ci-triage/log.jsonl`, beside the run
 * journals. Pure.
 *
 * @example
 * defaultTriageLogPath({ env: {}, home_dir: '/Users/me' })
 * // '/Users/me/.local/state/luca/ci-triage/log.jsonl'
 * defaultTriageLogPath({ env: { LUCA_CI_TRIAGE_LOG: '/tmp/t.jsonl' }, home_dir: '/Users/me' })
 * // '/tmp/t.jsonl'
 */
export const defaultTriageLogPath = ({
    env,
    home_dir,
}: {
    env: Record<string, string | undefined>
    home_dir: string
}): string => {
    const override = env.LUCA_CI_TRIAGE_LOG?.trim()
    return override !== undefined && override !== ''
        ? override
        : join(home_dir, '.local', 'state', 'luca', 'ci-triage', 'log.jsonl')
}

/**
 * The `triage` entry for one triage that ran: Clef's answer, or nulls and
 * the error when it failed. Pure.
 *
 * @example
 * triageEntry({ target, result, cutoff: 0.74, clef_model: '@cf/cloudflare/clef', timestamp: '2026-12-02T10:00:00.000Z' })
 * // { kind: 'triage', repo: 'o/r', pr: 12, run_id: 345, decision: 'fix', confidence: 0.95, … }
 */
export const triageEntry = ({
    target,
    result,
    cutoff,
    clef_model,
    timestamp,
}: {
    target: TriageTarget
    result: CiTriageResult
    cutoff: number
    clef_model: string
    timestamp: string
}): TriageEntry => {
    const answer = result.answer
    return {
        kind: 'triage',
        timestamp,
        repo: target.repo,
        pr: target.pr,
        run_id: target.run_id,
        attempt: target.attempt,
        head_sha: target.sha,
        decision: answer?.decision ?? null,
        confidence: answer?.confidence ?? null,
        p_rerun: answer?.p_rerun ?? null,
        p_fix: answer?.p_fix ?? null,
        hint: answer?.hint ?? null,
        cutoff,
        clef_model,
        decided_by: answer?.decided_by ?? null,
        error: result.error,
    }
}

/**
 * Appends one entry as a JSON line, creating the log's folder first.
 * Never throws: a failed write comes back as `{ ok: false, error }`.
 *
 * @example
 * const wrote = appendTriageLog({ path, entry })
 * if (!wrote.ok) console.error(`Could not write the CI triage log: ${wrote.error}`)
 */
export const appendTriageLog = ({
    path,
    entry,
}: {
    path: string
    entry: TriageLogEntry
}): { ok: true } | { ok: false; error: string } => {
    try {
        mkdirSync(dirname(path), { recursive: true })
        appendFileSync(path, `${JSON.stringify(entry)}\n`)
        return { ok: true }
    } catch (error) {
        return { ok: false, error: String(error) }
    }
}

/**
 * The log's entries from its text. Blank lines are ignored; a line that is
 * not JSON or not a known entry is skipped and counted. Pure.
 *
 * @example
 * parseTriageLog({ text: '{"kind":"outcome",…}\nnot json\n' }) // { entries: [ … ], skipped: 1 }
 */
export const parseTriageLog = ({ text }: { text: string }): TriageLog => {
    const entries: TriageLogEntry[] = []
    let skipped = 0
    for (const line of text.split('\n')) {
        if (line.trim() === '') continue
        let raw: unknown
        try {
            raw = JSON.parse(line)
        } catch {
            skipped++
            continue
        }
        const parsed = TriageLogEntrySchema.safeParse(raw)
        if (parsed.success) entries.push(parsed.data)
        else skipped++
    }
    return { entries, skipped }
}

/**
 * Reads the log at `path`; a missing file is an empty log. Never throws:
 * an unreadable file is an empty log too.
 *
 * @example
 * const { entries, skipped } = readTriageLog({ path })
 */
export const readTriageLog = ({ path }: { path: string }): TriageLog => {
    try {
        if (!existsSync(path)) return { entries: [], skipped: 0 }
        return parseTriageLog({ text: readFileSync(path, 'utf8') })
    } catch {
        return { entries: [], skipped: 0 }
    }
}

/** The key of one run: `owner/name#run_id`. Pure. */
export const runKey = ({
    repo,
    run_id,
}: {
    repo: string
    run_id: number
}): string => `${repo}#${run_id}`

/**
 * Each run's outcome: the latest one in the log, except that a manual
 * outcome always beats an auto one. Pure.
 *
 * @example
 * resolveOutcomes({ entries }).get('o/r#345')?.outcome // 'rerun-passed'
 */
export const resolveOutcomes = ({
    entries,
}: {
    entries: TriageLogEntry[]
}): Map<string, OutcomeEntry> => {
    const outcomes = new Map<string, OutcomeEntry>()
    for (const entry of entries) {
        if (entry.kind !== 'outcome') continue
        const key = runKey(entry)
        const held = outcomes.get(key)
        if (held?.source === 'manual' && entry.source === 'auto') continue
        outcomes.set(key, entry)
    }
    return outcomes
}

/**
 * The latest triage that gave an answer for each run, in log order: the
 * one scored and checked for an outcome. Failed triages are left out. Pure.
 *
 * @example
 * latestTriages({ entries }).map((t) => t.run_id) // [345, 346]
 */
export const latestTriages = ({
    entries,
}: {
    entries: TriageLogEntry[]
}): TriageEntry[] => {
    const latest = new Map<string, TriageEntry>()
    for (const entry of entries) {
        if (entry.kind !== 'triage' || entry.decision === null) continue
        const key = runKey(entry)
        latest.delete(key)
        latest.set(key, entry)
    }
    return [...latest.values()]
}
