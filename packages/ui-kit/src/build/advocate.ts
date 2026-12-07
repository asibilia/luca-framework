import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * `ui-kit advocate install`: copies the UI kit advocate, a Claude Code
 * subagent that reviews plans against the kit, from the package's
 * `agents/` folder into the app's `.claude/agents/`. The advocate holds no
 * kit knowledge of its own: each run it reads the kit's README and
 * `docs/ui-kit-*.md` guides from `node_modules/@alecsibilia/ui-kit/`, so it
 * matches the kit version the app has installed.
 */

/** The advocate's file name, in the package and in the app. */
export const ADVOCATE_FILE = 'ui-kit-advocate.md'

/** Where the app keeps it, from the app's folder. */
export const ADVOCATE_TARGET = join('.claude', 'agents', ADVOCATE_FILE)

/**
 * The advocate the package ships. `src/build/` in the repo and
 * `dist/build/` when installed are both two folders under the package.
 */
export const shippedAdvocate = (): string =>
    fileURLToPath(new URL(`../../agents/${ADVOCATE_FILE}`, import.meta.url))

/** What `installAdvocate` did. */
export type AdvocateInstall =
    | { readonly status: 'installed'; readonly target: string }
    | { readonly status: 'replaced'; readonly target: string }
    | { readonly status: 'up-to-date'; readonly target: string }
    | { readonly status: 'refused'; readonly target: string }

/**
 * Copies the advocate into `<appDir>/.claude/agents/`. A different file
 * already there is kept (`refused`) unless `force`; the same file is left
 * as is (`up-to-date`). `target` is from the app's folder.
 *
 * @example
 * installAdvocate({ appDir: process.cwd(), source: shippedAdvocate(), force: false })
 * // { status: 'installed', target: '.claude/agents/ui-kit-advocate.md' }
 */
export function installAdvocate({
    appDir,
    source,
    force,
}: {
    appDir: string
    source: string
    force: boolean
}): AdvocateInstall {
    const target = ADVOCATE_TARGET
    const full = join(appDir, target)
    const text = readFileSync(source, 'utf8')
    const exists = existsSync(full)
    if (exists && readFileSync(full, 'utf8') === text) {
        return { status: 'up-to-date', target }
    }
    if (exists && !force) return { status: 'refused', target }
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, text)
    return { status: exists ? 'replaced' : 'installed', target }
}

/** One line on what `installAdvocate` did, for the command's output. */
export function describeAdvocateInstall({
    install,
}: {
    install: AdvocateInstall
}): string {
    const { status, target } = install
    switch (status) {
        case 'installed':
            return `Installed the UI kit advocate in ${target}. Claude Code loads it in new sessions, as the ui-kit-advocate subagent.`
        case 'replaced':
            return `Replaced ${target} with this kit version's UI kit advocate (--force).`
        case 'up-to-date':
            return `${target} is already this kit version's UI kit advocate.`
        case 'refused':
            return `${target} already exists and differs from this kit version's advocate. Kept it. Run \`ui-kit advocate install --force\` to replace it.`
    }
}
