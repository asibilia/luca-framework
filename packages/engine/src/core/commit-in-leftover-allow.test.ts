import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { commitIn, type BuildContext } from './execute-build'

import { createScriptedLauncher } from '../agents/scripted-launcher'
import { EngineConfigSchema } from '../config/engine-config'
import { createGitAdapter } from '../git/git-adapter'
import { createJournal } from '../journal/journal'
import type { JournalRecord } from '../journal/journal-record'
import { replayRun } from '../journal/replay'
import { git } from '../testing/practice-repo'
import { createInMemoryTracker } from '../tracker/in-memory-tracker'

/**
 * The leftover scan in `commitIn` on a real git repo for `leftover_allow` on
 * code files (#896), UI-kit / Alchemy conventions (#897), and `fixtures/` +
 * `*.check.ts(x)` (#886).
 */

let root = ''
let repo = ''

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'luca-engine-commit-allow-'))
    repo = join(root, 'repo')
    await mkdir(join(repo, 'src'), { recursive: true })
    await git(repo, 'init', '-q', '-b', 'main')
    await git(repo, 'config', 'user.email', 'luca@example.com')
    await git(repo, 'config', 'user.name', 'Luca')
    await Bun.write(join(repo, 'src', 'index.ts'), 'export {}\n')
    await git(repo, 'add', '-A')
    await git(repo, 'commit', '-q', '-m', 'first')
})

afterEach(async () => {
    await rm(root, { recursive: true, force: true })
})

const contextWith = ({ config = {} }: { config?: object }): BuildContext => ({
    git: createGitAdapter({ repo_root: repo }),
    launcher: createScriptedLauncher({ turns: [] }),
    journal: createJournal({ file: join(root, 'run-1', 'journal.jsonl') }),
    tracker: createInMemoryTracker({ issues: [], sub_tickets: {} }),
    state: {
        ...replayRun({ records: [] }),
        prepare_made: [],
        changesets: false,
    },
    config: EngineConfigSchema.parse(config),
    run_dir: join(root, 'run-1'),
    step: { run_id: 'run-1', first_seq: 1, redo: false },
})

const byKind = <K extends JournalRecord['kind']>({
    records,
    kind,
}: {
    records: JournalRecord[]
    kind: K
}) =>
    records.filter(
        (record): record is Extract<JournalRecord, { kind: K }> =>
            record.kind === kind
    )

const writeFiles = async ({ files }: { files: Record<string, string> }) => {
    for (const [path, content] of Object.entries(files)) {
        await Bun.write(join(repo, path), content)
    }
}

describe('commitIn and leftover_allow for code files (#896)', () => {
    test('leftover_allow lets an unimported code file and markdown file pass, journals both as config_pattern, and commits them', async () => {
        await writeFiles({
            files: {
                'packages/website/src/custom-entry.ts':
                    'export const boot = () => 1\n',
                'handbook/guide.md': '# Guide\n\nSetup steps.\n',
            },
        })
        const context = contextWith({
            config: {
                checks: { test: 'bun test' },
                leftover_allow: [
                    'packages/website/src/custom-*.ts',
                    'handbook/**/*.md',
                ],
            },
        })

        await commitIn({
            context,
            cwd: repo,
            ticket: 11,
            stage: 'green',
            message: 'green: #11',
            mention_text: '',
        })

        const records = context.journal.read()
        const scan = byKind({ records, kind: 'leftover_scan' }).at(-1)
        expect(scan?.content.hits).toEqual([])
        expect(scan?.content.passed).toEqual([
            { path: 'handbook/guide.md', reason: 'config_pattern' },
            {
                path: 'packages/website/src/custom-entry.ts',
                reason: 'config_pattern',
            },
        ])
        expect(
            byKind({ records, kind: 'commit_made' })[0]?.content.files
        ).toEqual(['handbook/guide.md', 'packages/website/src/custom-entry.ts'])
    })

    test('an unmatched unimported code file is still flagged and blocks the commit', async () => {
        await writeFiles({
            files: {
                'packages/website/src/custom-entry.ts':
                    'export const boot = () => 1\n',
                'src/stray.ts': 'export const stray = 1\n',
            },
        })
        const context = contextWith({
            config: {
                checks: { test: 'bun test' },
                leftover_allow: ['packages/website/src/custom-*.ts'],
            },
        })

        await commitIn({
            context,
            cwd: repo,
            ticket: 11,
            stage: 'green',
            message: 'green: #11',
            mention_text: '',
        })

        const records = context.journal.read()
        expect(
            byKind({ records, kind: 'leftover_scan' }).at(-1)?.content.hits
        ).toEqual([
            {
                path: 'src/stray.ts',
                reason: 'a new script or module that nothing uses',
            },
        ])
        expect(byKind({ records, kind: 'commit_made' })).toEqual([])
    })
})

describe('commitIn and UI-kit / Alchemy conventions (#897)', () => {
    test('UI-kit convention files and alchemy.run.ts pass with 0 hits and are committed without imports', async () => {
        const paths = [
            'packages/website/alchemy.run.ts',
            'packages/website/src/browser-tasks/sim.task.lazy.ts',
            'packages/website/src/browser-tasks/sim.worker.ts',
            'packages/website/src/components/card.component.tsx',
            'packages/website/src/entry-client.tsx',
            'packages/website/src/entry-server.tsx',
            'packages/website/src/security.ts',
            'packages/website/src/server/services/heroes-db.services.ts',
        ]
        await writeFiles({
            files: Object.fromEntries(
                paths.map((path) => [path, 'export const ok = true\n'])
            ),
        })
        const context = contextWith({
            config: { checks: { test: 'bun test' } },
        })

        await commitIn({
            context,
            cwd: repo,
            ticket: 12,
            stage: 'green',
            message: 'green: #12',
            mention_text: '',
        })

        const records = context.journal.read()
        expect(
            byKind({ records, kind: 'leftover_scan' }).at(-1)?.content.hits
        ).toEqual([])
        expect(
            byKind({ records, kind: 'commit_made' })[0]?.content.files
        ).toEqual(paths)
    })
})

describe('commitIn and fixtures/ + *.check.ts(x) (#886)', () => {
    test('files under fixtures/ and *.check.ts(x) pass with 0 hits and are committed without imports', async () => {
        const paths = [
            'packages/pkg/fixtures/case/sample.ts',
            'packages/pkg/src/types.check.tsx',
            'src/proof.check.ts',
        ]
        await writeFiles({
            files: Object.fromEntries(
                paths.map((path) => [path, 'export const ok = true\n'])
            ),
        })
        const context = contextWith({
            config: { checks: { test: 'bun test' } },
        })

        await commitIn({
            context,
            cwd: repo,
            ticket: 13,
            stage: 'green',
            message: 'green: #13',
            mention_text: '',
        })

        const records = context.journal.read()
        expect(
            byKind({ records, kind: 'leftover_scan' }).at(-1)?.content.hits
        ).toEqual([])
        expect(
            byKind({ records, kind: 'commit_made' })[0]?.content.files
        ).toEqual(paths)
    })

    test('an unmentioned src/scratch.ts beside fixtures/ and *.check.ts(x) still blocks the commit', async () => {
        await writeFiles({
            files: {
                'packages/pkg/fixtures/case/sample.ts':
                    'export const ok = true\n',
                'packages/pkg/src/types.check.tsx': 'export const ok = true\n',
                'src/proof.check.ts': 'export const ok = true\n',
                'src/scratch.ts': 'export const stray = true\n',
            },
        })
        const context = contextWith({
            config: { checks: { test: 'bun test' } },
        })

        await commitIn({
            context,
            cwd: repo,
            ticket: 13,
            stage: 'green',
            message: 'green: #13',
            mention_text: '',
        })

        const records = context.journal.read()
        const hits =
            byKind({ records, kind: 'leftover_scan' }).at(-1)?.content.hits ??
            []
        expect(hits).toContainEqual({
            path: 'src/scratch.ts',
            reason: 'a new script or module that nothing uses',
        })
        expect(byKind({ records, kind: 'commit_made' })).toEqual([])
    })
})
