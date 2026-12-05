#!/usr/bin/env bun
/**
 * `bun run lint:fix`: fixes what the lint and the formatter can fix.
 *
 * One `oxlint --fix` run applies one round of fixes, and a fix can leave
 * something the next round fixes, so it runs again until the number of
 * findings left stops going down (at most `MAX_ROUNDS` runs). Then `oxfmt`
 * formats the repo, which also sorts the imports. Last, plain `oxlint`
 * reports what is left, and its exit code is this script's.
 *
 * Usage: bun scripts/lint-fix.ts
 */
import { $ } from 'bun'

/** More rounds than a real fix has needed (18, on a fully shuffled engine). */
export const MAX_ROUNDS = 25

/**
 * Runs `fix` until it reports no findings left, or the same or more than the
 * round before, or `max_rounds` runs.
 *
 * @param fix - One fix round; resolves to the number of findings left after it.
 * @param max_rounds - The most rounds to run.
 * @returns The rounds run and the findings left after the last one.
 *
 * @example
 * ```typescript
 * const left = [5, 2, 0]
 * await fixUntilStable({ fix: async () => left.shift() ?? 0, max_rounds: 10 })
 * // { rounds: 3, findings: 0 }
 * ```
 */
export const fixUntilStable = async ({
    fix,
    max_rounds,
}: {
    fix: () => Promise<number>
    max_rounds: number
}): Promise<{ rounds: number; findings: number }> => {
    let findings = Number.POSITIVE_INFINITY
    let rounds = 0
    while (rounds < max_rounds) {
        const left = await fix()
        rounds += 1
        const stable = left === 0 || left >= findings
        findings = left
        if (stable) break
    }
    return { rounds, findings }
}

/** One `oxlint --fix` round; the number of findings it leaves. */
const oxlintFixRound = async (): Promise<number> => {
    const out = await $`oxlint --fix --format=json`.quiet().nothrow().text()
    const parsed: unknown = JSON.parse(out)
    if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'diagnostics' in parsed &&
        Array.isArray(parsed.diagnostics)
    ) {
        return parsed.diagnostics.length
    }
    throw new Error(`oxlint --format=json printed no diagnostics list: ${out}`)
}

if (import.meta.main) {
    const { rounds } = await fixUntilStable({
        fix: oxlintFixRound,
        max_rounds: MAX_ROUNDS,
    })
    console.log(`oxlint --fix: ${rounds} round(s)`)
    await $`oxfmt`
    const { exitCode } = await $`oxlint`.nothrow()
    process.exit(exitCode)
}
