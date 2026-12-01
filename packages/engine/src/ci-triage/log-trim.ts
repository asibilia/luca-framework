import sortBy from 'lodash/sortBy'

/**
 * Cuts a raw `gh run view --log-failed` log (often ~900 KB, mostly bun's
 * `(pass)` lines) down to the lines around its errors, so both CI triage
 * pipelines (#814) read the same short log.
 */

/** The default size cap, in characters. */
export const DEFAULT_MAX_CHARS = 12_000

/** Lines kept before and after each marked line. */
const LINES_BEFORE = 15
const LINES_AFTER = 10

/** Shown where lines were left out. */
const GAP = '…'

/** gh's `job<TAB>step<TAB>` prefix. */
const GH_PREFIX = /^[^\t\n]*\t[^\t\n]*\t/

/** A BOM and the ISO timestamp GitHub puts on every line. */
const TIMESTAMP = /^\uFEFF?\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ?/

/**
 * ANSI color and cursor codes: the real escape byte, or the literal `^[`
 * that `gh run view --log-failed` prints in its place.
 */
// eslint-disable-next-line no-control-regex
const ANSI = /(?:\u001b|\^\[)\[[0-9;?]*[A-Za-z]/g

/** Lines that say nothing about a failure. */
const NOISE = /\(pass\)|##\[(?:group|endgroup)\]/

/** Lines worth keeping, with their neighbors. */
const MARK =
    /\(fail\)|error|##\[error\]|exited with code|expect\(|^\s*[+-] |over the limit|not found|missing/i

/**
 * Marks that name the failure itself, not just any line with "error" in it
 * (app logs at `level: error` are common in test output). Their windows are
 * kept first when the log is over the cap.
 */
const STRONG = /\(fail\)|##\[error\]|exited with code|expect\(|over the limit/i

/** One log line without gh's prefix, timestamp or color codes. Pure. */
const cleanLine = (line: string): string =>
    line
        .replace(GH_PREFIX, '')
        .replace(TIMESTAMP, '')
        .replace(ANSI, '')
        .trimEnd()

/** The lines left after cleaning, with noise dropped and blank runs cut to one. */
const usefulLines = (log: string): string[] =>
    log
        .split(/\r?\n/)
        .map(cleanLine)
        .filter((line) => !NOISE.test(line))
        .filter((line, i, all) => line !== '' || (i > 0 && all[i - 1] !== ''))

/** Merged `[start, end]` windows (inclusive) around the lines `marked` picks. */
const windowsAround = ({
    lines,
    marked,
}: {
    lines: string[]
    marked: (line: string) => boolean
}): [number, number][] => {
    const windows: [number, number][] = []
    lines.forEach((line, i) => {
        if (!marked(line)) return
        const start = Math.max(0, i - LINES_BEFORE)
        const end = Math.min(lines.length - 1, i + LINES_AFTER)
        const last = windows.at(-1)
        if (last !== undefined && start <= last[1] + 1) {
            last[1] = Math.max(last[1], end)
        } else {
            windows.push([start, end])
        }
    })
    return windows
}

/** The kept lines in log order, with `…` wherever lines were left out. */
const render = ({
    lines,
    kept,
}: {
    lines: string[]
    kept: Set<number>
}): string => {
    const out: string[] = []
    let previous = -1
    for (const i of sortBy([...kept])) {
        if (i !== previous + 1) out.push(GAP)
        out.push(lines[i] ?? '')
        previous = i
    }
    if (previous !== lines.length - 1) out.push(GAP)
    return out.join('\n')
}

/**
 * The parts of a CI log around its errors: gh's `job/step/timestamp` prefix
 * and ANSI codes (real or gh's literal `^[`) stripped; `(pass)` and
 * `##[group]` lines dropped; each line that looks like a failure (`(fail)`,
 * `error`, `##[error]`, `exited with code`, `expect(`, a `+`/`-` diff line,
 * `over the limit`, `not found`, `missing`) kept with 15 lines before and 10
 * after, gaps shown as `…`. Over `max_chars`, windows around strong marks
 * (`(fail)`, `##[error]`, `exited with code`, `expect(`, `over the limit`)
 * go in first, then the rest, latest first in each group (errors cluster at
 * the end), each whole or not at all; a single window too big for the cap
 * keeps its tail. It does not depend on bun test output, so a lint or shell
 * `::error::` failure keeps its message. A log with no marked line keeps its
 * last 25 lines. Pure.
 *
 * @example
 * trimLog({ log: rawLog }) // '…\nerror: script "lint" exited with code 1\n…'
 */
export const trimLog = ({
    log,
    max_chars = DEFAULT_MAX_CHARS,
}: {
    log: string
    max_chars?: number
}): string => {
    const lines = usefulLines(log)
    const strong = windowsAround({ lines, marked: (line) => STRONG.test(line) })
    const weak = windowsAround({
        lines,
        marked: (line) => MARK.test(line) && !STRONG.test(line),
    })
    const candidates = [...strong.reverse(), ...weak.reverse()]
    if (candidates.length === 0) {
        const start = Math.max(0, lines.length - (LINES_BEFORE + LINES_AFTER))
        candidates.push([start, lines.length - 1])
    }
    const kept = new Set<number>()
    // Each kept line costs its length plus a newline, plus room for gap marks.
    let size = 0
    for (const [start, end] of candidates) {
        const fresh: number[] = []
        for (let i = start; i <= end; i += 1) if (!kept.has(i)) fresh.push(i)
        const cost = fresh.reduce(
            (sum, i) => sum + (lines[i] ?? '').length + 1,
            GAP.length * 2 + 2
        )
        if (size + cost > max_chars) continue
        fresh.forEach((i) => kept.add(i))
        size += cost
    }
    if (kept.size === 0) {
        const [start, end] = candidates[0] ?? [0, 0]
        const text = lines.slice(start, end + 1).join('\n')
        return `${GAP}\n${text.slice(text.length - (max_chars - GAP.length - 1))}`
    }
    return render({ lines, kept })
}
