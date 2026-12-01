import uniq from 'lodash/uniq'

/**
 * Plain-code signals for the CI triage POC's `system_one_v2` (#814),
 * computed from a failed job's trimmed log, Clairic's facts and the run's
 * changed files. They do not decide: the final LLM reads them beside the
 * facts. Every function here is pure.
 */

/** Does the failure point at the change? */
export type TouchesChange = {
    value: 'yes' | 'no' | 'unknown'
    /** How each match was made: `file: …`, `name: …`, `dir: …`, `package: …`. */
    matched: string[]
}

/** One regex family that matched, with the first line it matched. */
export type SignalHit = { family: string; line: string }

/** A run's history: the base branch before it, and its own attempts. */
export type RunHistory = {
    /** Did this workflow pass on the base branch recently (before this run)? */
    base_passed_recently: 'yes' | 'no' | 'unknown'
    base_runs: { passed: number; failed: number; other: number }
    /** `true` when the history had no base-branch runs and fell back to any branch. */
    base_fell_back_to_any_branch: boolean
    /** The attempts listed: never a later one than the case's. */
    attempts: { attempt: number; conclusion: string }[]
    /** Did an attempt after the triaged one pass? Unknown when none is listed. */
    later_attempt_passed: 'yes' | 'no' | 'unknown'
}

/** File names a log mentions all the time, whatever failed. */
const COMMON_NAMES = new Set([
    'package.json',
    'bun.lock',
    'bun.lockb',
    'package-lock.json',
    'tsconfig.json',
    'readme.md',
    'changelog.md',
    'index.ts',
    'index.js',
])

/** Folders too broad to say a failure is near a change. */
const BROAD_DIRS = new Set([
    '.',
    'src',
    'lib',
    'test',
    'tests',
    'docs',
    'scripts',
    '.changeset',
    '.github',
    '.github/workflows',
])

/** Top folders whose first child is a package. */
const PACKAGE_ROOTS = new Set([
    'packages',
    'apps',
    'libs',
    'services',
    'crates',
])

/** Path-like tokens: `a/b.ts`, `a/b.ts:12`, `name.test.ts`. */
const PATH_TOKEN =
    /(?:[\w@.-]+\/)+[\w@.-]+\.[A-Za-z]{1,5}\b|\b[\w-]+\.(?:test|spec)\.[jt]sx?\b/g

/** Paths of tools and the runner, never the repo's own files. */
const OUTSIDE_PATH =
    /node_modules\/|^\/(?:opt|usr|tmp|var|etc|bin)\/|\.bun\/|^https?:/

const escapeRegex = (text: string): string =>
    text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const dirOf = (path: string): string => {
    const cut = path.lastIndexOf('/')
    return cut === -1 ? '.' : path.slice(0, cut)
}

const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/** `packages/engine` for `packages/engine/src/x.ts`, or `null`. */
const packageOf = (path: string): string | null => {
    const [top = '', name] = path.split('/')
    return PACKAGE_ROOTS.has(top) &&
        name !== undefined &&
        path.split('/').length > 2
        ? `${top}/${name}`
        : null
}

/**
 * Whether the failure's text (the failing test, file:line, error message
 * and the trimmed log) names a changed file (`file`), its file name
 * (`name`, if not a common one like `package.json`), its folder (`dir`,
 * if not a broad one like `src`), or its package (`package`, as
 * `packages/<name>`). `unknown` when there are no changed files or the
 * text holds no repo path at all; `no` when it holds paths and none match.
 *
 * @example
 * touchesChange({ changed_files: ['.luca/config.json'], texts: ['(fail) x [src/a.test.ts:3]'] })
 * // { value: 'no', matched: [] }
 */
export const touchesChange = ({
    changed_files,
    texts,
}: {
    changed_files: string[]
    texts: (string | null | undefined)[]
}): TouchesChange => {
    const text = texts.filter((part) => typeof part === 'string').join('\n')
    const paths = uniq(text.match(PATH_TOKEN) ?? []).filter(
        (path) => !OUTSIDE_PATH.test(path)
    )
    const matched: string[] = []
    for (const file of changed_files) {
        const name = baseName(file)
        const dir = dirOf(file)
        const pkg = packageOf(file)
        if (file.includes('/') && text.includes(file))
            matched.push(`file: ${file}`)
        else if (
            !COMMON_NAMES.has(name.toLowerCase()) &&
            new RegExp(`(^|[^\\w.-])${escapeRegex(name)}($|[^\\w-])`).test(text)
        )
            matched.push(`name: ${file}`)
        else if (!BROAD_DIRS.has(dir) && text.includes(`${dir}/`))
            matched.push(`dir: ${dir}`)
        else if (pkg !== null && text.includes(`${pkg}/`))
            matched.push(`package: ${pkg}`)
    }
    const value =
        matched.length > 0
            ? 'yes'
            : changed_files.length === 0 || paths.length === 0
              ? 'unknown'
              : 'no'
    return { value, matched: uniq(matched) }
}

/** Config and docs: `.json`, `.yml`, `.yaml`, `.md`, `.toml`, and dotfiles. */
const CONFIG_FILE = /\.(?:json|ya?ml|md|toml)$|(?:^|\/)\.[^/]+$/i

/**
 * Whether every changed file is config or docs; `null` with no files.
 *
 * @example
 * onlyConfigChanged({ changed_files: ['.luca/config.json'] }) // true
 */
export const onlyConfigChanged = ({
    changed_files,
}: {
    changed_files: string[]
}): boolean | null =>
    changed_files.length === 0
        ? null
        : changed_files.every((file) => CONFIG_FILE.test(file))

/** Signs the runner, toolchain, secrets or repo settings are wrong. */
export const SETUP_FAMILIES: Record<string, RegExp[]> = {
    version_mismatch: [
        /\bis\s+v?\d+\.\d+[\w.]*\b.*\bwants?\s+v?\d+\.\d+/i,
        /\brequires?\b.*\bversion\b.*\d+\.\d+/i,
        /\bnode version\b.*\d/i,
        /\bincompatible\b.*\bversion\b|\bexpected version\b/i,
        /\bunsupported engine\b/i,
    ],
    missing_tool: [
        /command not found/i,
        /\bis not installed\b|\bnot installed\b/i,
        /ENOENT.*\b(?:spawn|posix_spawn|uv_spawn)\b|\bspawn\b.*ENOENT/i,
        /executable file not found/i,
    ],
    missing_secret: [
        /\bmust be provided\b/i,
        /\bset [A-Z][A-Z0-9_]{3,}\b/,
        /\b(?:is|are) not set\b|\bnot set\b.*\b(?:env|variable|secret|token|key)/i,
        /\bmissing\b.*\b(?:secrets?|credentials?|api key|(?:access|auth|api|npm|github) token|[A-Z][A-Z0-9_]*_TOKEN)\b/i,
        /\b(?:secret|token)s?\b.*\b(?:is missing|is empty|is required|not found|not provided)\b/i,
        /\benvironment variable\b.*\b(?:required|missing|not set)\b/i,
    ],
    permission: [
        /\bnot permitted\b/i,
        /Resource not accessible by integration/i,
        /(?:HTTP|status|code|error)\D{0,10}\b403\b|\b403 Forbidden\b/i,
        /\bpermission denied\b/i,
    ],
}

/** Signs of a network, registry or runner blip. */
export const TRANSIENT_FAMILIES: Record<string, RegExp[]> = {
    http_5xx: [
        /\bHTTP\s*50[234]\b|\b(?:status|code)\W{0,3}50[234]\b|\b50[234] (?:Bad Gateway|Service Unavailable|Gateway Time-?out)\b/i,
    ],
    connection: [
        /other side closed/i,
        /\bECONNRESET\b|\bETIMEDOUT\b|\bEAI_AGAIN\b/,
        /socket hang up/i,
    ],
    rate_limit: [/\brate limit/i, /\b429\b|Too Many Requests/i],
    github_api: [/Something went wrong while executing your query/i],
    registry: [/Failed to save packument/i],
    test_timeout: [/test timed out after/i],
    between_tests: [/Unhandled error between tests/i],
}

/** An app's own JSON log line (`{"level":"error",…}`), printed by passing tests too. */
const APP_LOG_LINE = /^\s*\{.*"level"\s*:/

/**
 * Each family whose regexes match a line of `text`, with the first line
 * (trimmed, at most 240 chars) it matched, in family order. An app's JSON
 * log lines are skipped: tests that pass print them too.
 *
 * @example
 * findSignals({ text: 'error: Cloudflare PUT /x: HTTP 504', families: TRANSIENT_FAMILIES })
 * // [{ family: 'http_5xx', line: 'error: Cloudflare PUT /x: HTTP 504' }]
 */
export const findSignals = ({
    text,
    families,
}: {
    text: string
    families: Record<string, RegExp[]>
}): SignalHit[] => {
    const lines = text.split('\n').filter((line) => !APP_LOG_LINE.test(line))
    return Object.entries(families).flatMap(([family, patterns]) => {
        const line = lines.find((candidate) =>
            patterns.some((pattern) => pattern.test(candidate))
        )
        return line === undefined
            ? []
            : [{ family, line: line.trim().slice(0, 240) }]
    })
}

/** `created<TAB>sha<TAB>event<TAB>branch<TAB>attempt N<TAB>conclusion` rows. */
const historyConclusions = (text: string): string[] =>
    text
        .split('\n')
        .map((line) => line.split('\t'))
        .filter((cols) => /^\d{4}-\d{2}-\d{2}T/.test(cols[0] ?? ''))
        .map((cols) => cols.at(-1) ?? '')

/**
 * The run's history from `get_test_history`'s and `list_run_attempts`'
 * text: base-branch runs before this one (passed, failed, other), and the
 * listed attempts of this run (`attempt N<TAB>conclusion<TAB>…`).
 *
 * @example
 * runHistory({ test_history: 'Last 10 runs…:\n2026-01-01T00:00:00Z\tab\tpush\tmain\tattempt 1\tsuccess', run_attempts: 'attempt 1\tfailure\t…', attempt: 1 })
 * // { base_passed_recently: 'yes', base_runs: { passed: 1, failed: 0, other: 0 }, … }
 */
export const runHistory = ({
    test_history,
    run_attempts,
    attempt,
}: {
    test_history: string
    run_attempts: string
    attempt: number
}): RunHistory => {
    const conclusions = historyConclusions(test_history)
    const passed = conclusions.filter((c) => c === 'success').length
    const failed = conclusions.filter((c) => c === 'failure').length
    const attempts = run_attempts
        .split('\n')
        .map((line) => /^attempt (\d+)\t([^\t]+)/.exec(line))
        .filter((match) => match !== null)
        .map((match) => ({
            attempt: Number(match[1]),
            conclusion: match[2] ?? '',
        }))
    const later = attempts.filter((row) => row.attempt > attempt)
    return {
        base_passed_recently:
            conclusions.length === 0 ? 'unknown' : passed > 0 ? 'yes' : 'no',
        base_runs: {
            passed,
            failed,
            other: conclusions.length - passed - failed,
        },
        base_fell_back_to_any_branch: /^No runs of this workflow on /m.test(
            test_history
        ),
        attempts,
        later_attempt_passed:
            later.length === 0
                ? 'unknown'
                : later.some((row) => row.conclusion === 'success')
                  ? 'yes'
                  : 'no',
    }
}

/** The signals of one failed job. */
export type JobSignals = {
    touches_change: TouchesChange
    setup_signals: SignalHit[]
    transient_signals: SignalHit[]
}

/**
 * One failed job's signals, from its trimmed log, Clairic's facts about it
 * (`failing_test`, `file_line`, `error_message`; others are ignored) and
 * the run's changed files.
 *
 * @example
 * jobSignals({ log, facts: { failing_test: 'a > b', file_line: null }, changed_files })
 */
export const jobSignals = ({
    log,
    facts,
    changed_files,
}: {
    log: string
    facts: Record<string, unknown>
    changed_files: string[]
}): JobSignals => {
    const fact = (key: string): string | null => {
        const value = facts[key]
        return typeof value === 'string' ? value : null
    }
    return {
        touches_change: touchesChange({
            changed_files,
            texts: [
                fact('failing_test'),
                fact('file_line'),
                fact('error_message'),
                log,
            ],
        }),
        setup_signals: findSignals({ text: log, families: SETUP_FAMILIES }),
        transient_signals: findSignals({
            text: log,
            families: TRANSIENT_FAMILIES,
        }),
    }
}
