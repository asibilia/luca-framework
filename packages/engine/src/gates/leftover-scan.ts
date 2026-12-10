import { basename, extname } from 'node:path'

import type {
    LeftoverHit,
    LeftoverPass,
    LeftoverPassReason,
} from './gate-schemas'

import type { FileChange } from '../git/git-adapter'

/** Extensions of files that run or get imported. */
const CODE_EXTENSIONS = new Set([
    '.ts',
    '.tsx',
    '.js',
    '.mjs',
    '.cjs',
    '.sh',
    '.bash',
    '.zsh',
    '.py',
    '.rb',
])

const TOOL_LEFTOVER = /\.(log|orig|rej|bak|swp|swo|tmp|temp)$/i
const SCRATCH_NAME =
    /^(tmp|temp|scratch|scratchpad|debug|notes?|todo)([-_.]|$)/i
const SCRATCH_REASON = 'a scratch file'

/**
 * Whether a change is a scratch-named file the agent added. Only an added
 * file can be scratch: one the base branch already has (modified) is the
 * repo's, whatever its name, so a tracked `temp-files.test.ts` is never
 * flagged (#964). A rename shows as its new path, added, so a scratch-like
 * new name is still judged.
 */
const isNewScratch = ({ path, change }: FileChange): boolean =>
    change === 'added' && SCRATCH_NAME.test(basename(path))
const MARKDOWN_REASON = 'a new markdown file the spec and ticket do not name'

/**
 * Files a tool or framework loads by name, so nothing imports them: tool
 * configs (`vite.config.ts`, `eslint.config.mjs`), framework entry
 * (`entry.server.*`, `entry-server.*`, `entry.client.*`, `entry-client.*`),
 * root, routes, and middleware files, Alchemy deploy entries
 * (`alchemy.run.*`), type-check and UI-kit probe files (`*.check.ts(x)`,
 * `*.probe.ts(x)`), UI-kit convention modules (`*.services.ts`,
 * `*.component.tsx`, `*.task.lazy.ts`, `*-island.lazy.tsx`, `*.worker.*`),
 * and anything in a file-based router's folder, a `fixtures/` folder, or a
 * UI-kit convention path.
 */
const LOADED_BY_NAME = [
    /\.config\.(ts|js|mjs|cjs|mts|cts)$/i,
    /^entry[.-](server|client)\./i,
    /^(root|routes|middleware)\./i,
    /^alchemy\.run\.(ts|js|mjs|cjs|mts|cts)$/i,
    /\.(check|probe)\.tsx?$/i,
    /\.(services|task\.lazy)\.ts$/i,
    /\.component\.tsx$/i,
    /-island\.lazy\.tsx$/i,
    /\.worker\.(ts|js|mjs|cjs|mts|cts)$/i,
]
const ROUTER_FOLDER = /(^|\/)(app\/routes|pages|src\/app|src\/pages)\//
const FIXTURE_FOLDER = /(^|\/)fixtures\//
const UI_KIT_CONVENTION_PATH =
    /(^|\/)(src\/(site|sitemap-sources|resources|security|browser-tasks)\.ts|src\/document\.tsx|worker\/(server-app|objects|live)\.ts)$/

/**
 * A changeset an agent wrote: a new markdown file in `.changeset/` other than
 * its README. The engine writes the run's one changeset itself.
 */
export const isAgentChangeset = ({ path, change }: FileChange): boolean =>
    change === 'added' &&
    /^\.changeset\/[^/]+\.md$/.test(path) &&
    basename(path) !== 'README.md'

/** Whether a tool or framework loads this file by its name or folder. */
const loadedByName = (path: string): boolean =>
    LOADED_BY_NAME.some((pattern) => pattern.test(basename(path))) ||
    ROUTER_FOLDER.test(path) ||
    FIXTURE_FOLDER.test(path) ||
    UI_KIT_CONVENTION_PATH.test(path)

/** A new code file's name without its extension, as imports name it. */
export const importStem = (path: string): string =>
    basename(path).replace(/\.[^.]+$/, '')

/** New code files that need a "does anything use this?" answer. */
export const newCodeFiles = ({
    changes,
    test_files,
}: {
    changes: FileChange[]
    test_files: string[]
}): string[] =>
    changes
        .filter(({ change }) => change === 'added')
        .map(({ path }) => path)
        .filter((path) => CODE_EXTENSIONS.has(extname(path).toLowerCase()))
        .filter((path) => !test_files.includes(path))
        .filter((path) => importStem(path) !== 'index')
        .filter((path) => !loadedByName(path))

const isNewMarkdown = ({ path, change }: FileChange): boolean =>
    change === 'added' && extname(path).toLowerCase() === '.md'

/** Folders whose markdown is docs the repo asks for, at any depth (#520). */
const DOC_FOLDERS = new Set(['docs', 'adr'])

/** Whether a markdown file is a `README.md` or sits in a doc folder. */
const inDocPlace = (path: string): boolean =>
    basename(path) === 'README.md' ||
    path
        .split('/')
        .slice(0, -1)
        .some((folder) => DOC_FOLDERS.has(folder))

/**
 * Files the "named by the repo" rule can clear: scratch-named files, and
 * new markdown outside a doc place (#520). Each needs a "does a tracked or
 * newly added non-test file name it?" answer. (A new code file needs none:
 * its basename holds its import stem, so a file that names it already
 * makes it used.)
 */
export const nameCheckedFiles = ({
    changes,
}: {
    changes: FileChange[]
}): string[] =>
    changes
        .filter(
            (file) =>
                isNewScratch(file) ||
                (isNewMarkdown(file) && !inDocPlace(file.path))
        )
        .map(({ path }) => path)

/**
 * Why a changed file looks left behind by its name, if it does. Tool
 * leftovers (logs, backups, `.DS_Store`, test output) count even when the
 * base branch has the file, since a tool run rewrites them; the scratch
 * name only counts for an added file (#964).
 */
const nameHit = (file: FileChange): string | null => {
    const { path } = file
    // git lists a folder with its own repo as one path ending in a slash.
    if (path.endsWith('/')) {
        return 'a folder with its own git repo in it, which git cannot commit as files'
    }
    const name = basename(path)
    if (name === '.DS_Store') return 'a Finder leftover (.DS_Store)'
    if (TOOL_LEFTOVER.test(name) || name.endsWith('~')) {
        return 'a log, backup, or merge leftover'
    }
    if (isNewScratch(file)) return SCRATCH_REASON
    if (/^junit.*\.xml$/i.test(name) || path.startsWith('coverage/')) {
        return 'test tool output'
    }
    return null
}

/** The leftover scan's inputs; see `scanLeftovers`. */
type ScanInputs = {
    changes: FileChange[]
    test_files: string[]
    mention_text: string
    used_code: Record<string, boolean>
    named?: string[]
    leftover_allow?: string[]
}

/** Whether any glob in `leftover_allow` matches `path`. */
const matchesAllow = ({
    path,
    leftover_allow,
}: {
    path: string
    leftover_allow: string[]
}): boolean =>
    leftover_allow.some((pattern) => new Bun.Glob(pattern).match(path))

/** Why a new markdown file the spec and ticket don't name may stay, if it may. */
const markdownPass = ({
    path,
    named,
    leftover_allow,
}: {
    path: string
    named: string[]
    leftover_allow: string[]
}): LeftoverPassReason | null => {
    if (inDocPlace(path)) return 'doc_place'
    if (named.includes(path)) return 'named_by_repo'
    if (matchesAllow({ path, leftover_allow })) {
        return 'config_pattern'
    }
    return null
}

/** The hits and passes among the changed files, before new code's use. */
const fileVerdicts = ({
    changes,
    mention_text,
    named = [],
    leftover_allow = [],
}: ScanInputs): { hits: LeftoverHit[]; passes: LeftoverPass[] } => {
    const hits: LeftoverHit[] = []
    const passes: LeftoverPass[] = []
    for (const file of changes) {
        const { path } = file
        if (file.change === 'deleted') continue
        const hit = nameHit(file)
        // A module the repo names, such as a TOC's `debug.lua`, isn't scratch.
        const reason =
            hit === SCRATCH_REASON && named.includes(path) ? null : hit
        if (reason !== null) hits.push({ path, reason })
        else if (
            isNewMarkdown(file) &&
            !mention_text.includes(basename(path))
        ) {
            const pass = markdownPass({ path, named, leftover_allow })
            if (pass === null) {
                hits.push({ path, reason: MARKDOWN_REASON })
            } else passes.push({ path, reason: pass })
        }
    }
    return { hits, passes }
}

/** Every hit and pass for `inputs`, including unused new code files. */
const verdicts = (
    inputs: ScanInputs
): { hits: LeftoverHit[]; passes: LeftoverPass[] } => {
    const { changes, test_files, used_code, leftover_allow = [] } = inputs
    const { hits, passes } = fileVerdicts(inputs)
    const alreadyHit = new Set(hits.map(({ path }) => path))
    for (const path of newCodeFiles({ changes, test_files })) {
        if (used_code[path] !== false) continue
        if (matchesAllow({ path, leftover_allow })) {
            if (!alreadyHit.has(path)) {
                passes.push({ path, reason: 'config_pattern' })
            }
        } else {
            hits.push({
                path,
                reason: 'a new script or module that nothing uses',
            })
        }
    }
    return { hits, passes }
}

/**
 * The leftover scan. Pure: given a worktree's changes, it lists the files the
 * engine must not commit. It runs before every engine commit.
 *
 * Blocks scratch files, logs, `.orig` and other tool leftovers, `.DS_Store`,
 * new markdown the spec and ticket don't name, new scripts or modules
 * that nothing uses, and a folder with its own git repo in it (which
 * `git add` can't take as files). Only an added file can be scratch: a
 * modified file the base branch has is never judged by its name (#964). A file a tool or framework loads by name
 * (`*.config.*`, `entry.server.*`, `entry-server.*`, UI-kit conventions,
 * `alchemy.run.*`, `*.check.ts(x)`, `*.probe.ts(x)`, files under a router
 * folder or `fixtures/`) is never "unused", and a scratch-named file the
 * repo names is not scratch. New markdown in a doc place, named by the
 * repo, or matching `leftover_allow`, and unused new code matching
 * `leftover_allow`, pass (#520, #896; see `leftoverPasses`).
 *
 * @param mention_text - The spec's and ticket's text; a new markdown file is
 *   fine if it names the file.
 * @param used_code - For each of `newCodeFiles(...)`, whether another file
 *   mentions it.
 * @param named - Those of `nameCheckedFiles(...)` whose basename a tracked
 *   or newly added non-test file names (a TOC, `package.json`, a config).
 * @param leftover_allow - The config's glob patterns for new markdown or
 *   unimported code files to let through.
 *
 * @example
 * const hits = scanLeftovers({ changes, test_files, mention_text, used_code, named })
 * if (hits.length > 0) console.error(hits)
 */
export const scanLeftovers = (inputs: ScanInputs): LeftoverHit[] =>
    verdicts(inputs).hits

/**
 * The new markdown or unimported code files `scanLeftovers` let through on
 * the same inputs, each with why (#520, #896), for the journal. Markdown the
 * spec or ticket names, and code that is used or loaded by name, aren't
 * listed: they always passed.
 *
 * @example
 * leftoverPasses({ ...inputs, changes: [{ path: 'docs/adr/0001.md', change: 'added' }] })
 * // [{ path: 'docs/adr/0001.md', reason: 'doc_place' }]
 */
export const leftoverPasses = (inputs: ScanInputs): LeftoverPass[] =>
    verdicts(inputs).passes
