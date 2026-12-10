import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import {
    leftoverPasses,
    nameCheckedFiles,
    scanLeftovers,
} from './leftover-scan'

import type { FileChange } from '../git/git-adapter'
import { parseStatus } from '../git/git-read'

describe('scanLeftovers', () => {
    test('a folder with its own git repo is a hit, since git cannot commit it as files', () => {
        const hits = scanLeftovers({
            changes: [
                { path: 'src/sum.ts', change: 'added' },
                { path: 'vendor/clone/', change: 'added' },
            ],
            test_files: [],
            mention_text: '',
            used_code: { 'src/sum.ts': true },
        })

        expect(hits).toEqual([
            {
                path: 'vendor/clone/',
                reason: 'a folder with its own git repo in it, which git cannot commit as files',
            },
        ])
    })
})

/** The scan of these new files, none of which anything imports. */
const scanUnused = (paths: string[]) =>
    scanLeftovers({
        changes: paths.map((path) => ({ path, change: 'added' as const })),
        test_files: [],
        mention_text: '',
        used_code: Object.fromEntries(paths.map((path) => [path, false])),
    })

describe('scanLeftovers and files loaded by name (#507)', () => {
    test('vite.config.ts and app/entry.server.tsx in a web package are not flagged as unused', () => {
        expect(
            scanUnused([
                'packages/web/vite.config.ts',
                'packages/web/app/entry.server.tsx',
            ])
        ).toEqual([])
    })

    test('config files of any tool, by the *.config.* name, are not flagged as unused', () => {
        expect(
            scanUnused([
                'vitest.config.ts',
                'eslint.config.mjs',
                'tailwind.config.js',
                'postcss.config.cjs',
                'packages/web/react-router.config.ts',
                'packages/site/astro.config.mjs',
            ])
        ).toEqual([])
    })

    test('framework entry, root, routes, and middleware files are not flagged as unused', () => {
        expect(
            scanUnused([
                'packages/web/app/entry.client.tsx',
                'packages/web/app/root.tsx',
                'packages/web/app/routes.ts',
                'packages/next/middleware.ts',
            ])
        ).toEqual([])
    })

    test('files under app/routes/, pages/, src/app/, and src/pages/ are not flagged as unused', () => {
        expect(
            scanUnused([
                'packages/web/app/routes/home.tsx',
                'packages/docs/pages/about.tsx',
                'packages/next/src/app/layout.tsx',
                'packages/site/src/pages/contact.tsx',
            ])
        ).toEqual([])
    })
})

describe('scanLeftovers still catches real leftovers (#507)', () => {
    test('a stray notes.md, an unused scratch.ts, and an unused ordinary module are flagged, while the framework files beside them are not', () => {
        const hits = scanUnused([
            'packages/web/vite.config.ts',
            'packages/web/app/entry.server.tsx',
            'packages/web/app/helpers.ts',
            'notes.md',
            'src/scratch.ts',
        ])

        expect([...new Set(hits.map(({ path }) => path))].sort()).toEqual([
            'notes.md',
            'packages/web/app/helpers.ts',
            'src/scratch.ts',
        ])
        expect(hits).toContainEqual({
            path: 'packages/web/app/helpers.ts',
            reason: 'a new script or module that nothing uses',
        })
    })
})

/** Scan inputs for added files with optional usage map and `leftover_allow`. */
const scanInputsFor = ({
    paths,
    used_code = Object.fromEntries(paths.map((path) => [path, false])),
    leftover_allow,
}: {
    paths: string[]
    used_code?: Record<string, boolean>
    leftover_allow?: string[]
}) => ({
    changes: paths.map((path): FileChange => ({ path, change: 'added' })),
    test_files: [],
    mention_text: '',
    used_code,
    ...(leftover_allow === undefined ? {} : { leftover_allow }),
})

describe('scanLeftovers and leftover_allow for code files (#896)', () => {
    test('unused code matching leftover_allow passes and appears in leftoverPasses as config_pattern, while unmatched unused code is flagged', () => {
        const inputs = scanInputsFor({
            paths: ['packages/website/src/custom-entry.ts', 'src/stray.ts'],
            leftover_allow: ['packages/website/src/custom-*.ts'],
        })

        expect(scanLeftovers(inputs)).toEqual([
            {
                path: 'src/stray.ts',
                reason: 'a new script or module that nothing uses',
            },
        ])
        expect(leftoverPasses(inputs)).toEqual([
            {
                path: 'packages/website/src/custom-entry.ts',
                reason: 'config_pattern',
            },
        ])
    })

    test('used code matching leftover_allow is not listed in leftoverPasses', () => {
        const inputs = scanInputsFor({
            paths: ['packages/website/src/custom-entry.ts'],
            used_code: { 'packages/website/src/custom-entry.ts': true },
            leftover_allow: ['packages/website/src/**'],
        })

        expect(scanLeftovers(inputs)).toEqual([])
        expect(leftoverPasses(inputs)).toEqual([])
    })

    test('a scratch-named code file is still flagged as scratch even under a broad leftover_allow, and is not in leftoverPasses', () => {
        const inputs = scanInputsFor({
            paths: ['src/scratch.ts'],
            leftover_allow: ['src/**'],
        })

        expect(scanLeftovers(inputs)).toEqual([
            { path: 'src/scratch.ts', reason: 'a scratch file' },
        ])
        expect(leftoverPasses(inputs)).toEqual([])
    })

    test('markdown and unused code matching leftover_allow pass together', () => {
        const inputs = scanInputsFor({
            paths: [
                'handbook/guide.md',
                'packages/website/src/custom-entry.ts',
            ],
            leftover_allow: [
                'handbook/**/*.md',
                'packages/website/src/custom-*.ts',
            ],
        })

        expect(scanLeftovers(inputs)).toEqual([])
        expect(leftoverPasses(inputs)).toEqual([
            { path: 'handbook/guide.md', reason: 'config_pattern' },
            {
                path: 'packages/website/src/custom-entry.ts',
                reason: 'config_pattern',
            },
        ])
    })
})

describe('scanLeftovers and UI-kit / Alchemy conventions (#897)', () => {
    test('UI-kit convention filenames, paths, and alchemy.run.* pass without being imported', () => {
        expect(
            scanUnused([
                'packages/website/src/entry-server.tsx',
                'packages/website/src/entry-client.tsx',
                'packages/website/src/server/services/heroes-db.services.ts',
                'packages/website/src/components/card.component.tsx',
                'packages/website/src/browser-tasks/sim.task.lazy.ts',
                'packages/website/src/browser-tasks/sim.worker.ts',
                'packages/website/src/components/chart-island.lazy.tsx',
                'packages/ui-kit/src/view/live.probe.ts',
                'packages/ui-kit/src/view/card.view.probe.tsx',
                'packages/website/alchemy.run.ts',
                'packages/website/src/site.ts',
                'packages/website/src/sitemap-sources.ts',
                'packages/website/src/resources.ts',
                'packages/website/src/security.ts',
                'packages/website/src/browser-tasks.ts',
                'packages/website/src/document.tsx',
                'packages/website/worker/server-app.ts',
                'packages/website/worker/objects.ts',
                'packages/website/worker/live.ts',
            ])
        ).toEqual([])
    })

    test('directly-imported non-convention files are still flagged when unused', () => {
        const paths = [
            'src/models/unused.model.ts',
            'src/schemas/unused.schema.ts',
            'src/views/unused.tsx',
            'src/lib/unused.ts',
            'src/nested/security.ts',
            'src/scratch.ts',
            'src/unused-helper.ts',
        ]
        const hits = scanUnused(paths)

        expect([...new Set(hits.map(({ path }) => path))].sort()).toEqual(
            [...paths].sort()
        )
        for (const path of paths) {
            expect(hits).toContainEqual({
                path,
                reason: 'a new script or module that nothing uses',
            })
        }
    })
})

describe('scanLeftovers and fixtures/ + *.check.ts(x) (#886)', () => {
    test('files under fixtures/ at any depth and *.check.ts(x) pass without being imported', () => {
        expect(
            scanUnused([
                'fixtures/a.ts',
                'packages/pkg/fixtures/case/src/file.ts',
                'packages/ui-kit/src/view/fixtures/live-rooms.ts',
                'src/proof.check.ts',
                'packages/pkg/src/types.check.tsx',
            ])
        ).toEqual([])
    })

    test('non-fixture folders named like fixtures, src/fixtures.ts, and src/scratch.ts are still flagged', () => {
        const paths = [
            'packages/app/my-fixtures/unused.ts',
            'src/fixtures.ts',
            'src/scratch.ts',
        ]
        const hits = scanUnused(paths)

        expect([...new Set(hits.map(({ path }) => path))].sort()).toEqual(
            [...paths].sort()
        )
        for (const path of paths) {
            expect(hits).toContainEqual({
                path,
                reason: 'a new script or module that nothing uses',
            })
        }
    })
})

describe('the engine README (#507)', () => {
    const readme = () =>
        Bun.file(
            join(
                import.meta.dir,
                '..',
                '..',
                'docs',
                'leftovers-and-commits.md'
            )
        ).text()

    /** The page's paragraphs and list items, one each. */
    const paragraphs = async () => (await readme()).split(/\n\s*\n/)

    test("documents the leftover scan's allowlist of files loaded by name", async () => {
        const text = await readme()
        const names = [
            '*.config.',
            'entry.server.',
            'entry.client.',
            'entry-server.',
            'entry-client.',
            'root.',
            'routes.',
            'middleware.',
            'alchemy.run.',
            '*.check.ts',
            '*.check.tsx',
            '*.probe.ts',
            '*.probe.tsx',
            '*.services.ts',
            '*.component.tsx',
            '*.task.lazy.ts',
            '*-island.lazy.tsx',
            '*.worker.',
            'app/routes/',
            'pages/',
            'src/app/',
            'src/pages/',
            'fixtures/',
            'src/site.ts',
            'src/sitemap-sources.ts',
            'src/resources.ts',
            'src/security.ts',
            'src/browser-tasks.ts',
            'src/document.tsx',
            'worker/server-app.ts',
            'worker/objects.ts',
            'worker/live.ts',
        ]

        expect(names.filter((name) => !text.includes(name))).toEqual([])
    })

    test('documents that leftover_allow applies to both markdown and code files', async () => {
        expect(
            (await paragraphs()).some(
                (paragraph) =>
                    paragraph.includes('leftover_allow') &&
                    /markdown/i.test(paragraph) &&
                    /code/i.test(paragraph)
            )
        ).toBe(true)
    })

    test('documents that a file the repo names (such as in a TOC) is neither unused nor scratch', async () => {
        expect(
            (await paragraphs()).some(
                (paragraph) =>
                    /scratch/i.test(paragraph) &&
                    /\bTOC\b|\.toc\b/i.test(paragraph) &&
                    /nothing uses|unused/i.test(paragraph)
            )
        ).toBe(true)
    })

    test("documents that an agent's changeset is dropped and journaled as changeset_dropped", async () => {
        expect(
            (await paragraphs()).some(
                (paragraph) =>
                    paragraph.includes('changeset_dropped') &&
                    /\.changeset\//.test(paragraph)
            )
        ).toBe(true)
    })
})

describe('scanLeftovers and files the base branch already has (#964)', () => {
    /** The scan of `changes`, with every new code file used. */
    const scanChanges = (changes: FileChange[]) =>
        scanLeftovers({
            changes,
            test_files: changes.map(({ path }) => path),
            mention_text: '',
            used_code: {},
        })

    test('a modified tracked test with a scratch-like name is not a hit, nor name-checked', () => {
        const changes: FileChange[] = [
            {
                path: 'packages/sync/sim/temp-files.test.ts',
                change: 'modified',
            },
        ]

        expect(scanChanges(changes)).toEqual([])
        expect(nameCheckedFiles({ changes })).toEqual([])
    })

    test('an added temp-notes.ts is still a scratch file', () => {
        const changes: FileChange[] = [
            { path: 'src/temp-notes.ts', change: 'added' },
        ]

        expect(
            scanLeftovers({
                changes,
                test_files: [],
                mention_text: '',
                used_code: { 'src/temp-notes.ts': true },
            })
        ).toEqual([{ path: 'src/temp-notes.ts', reason: 'a scratch file' }])
        expect(nameCheckedFiles({ changes })).toEqual(['src/temp-notes.ts'])
    })

    test('a tracked file renamed away from a scratch name passes; renamed to one, its new name is judged', () => {
        const away = parseStatus({
            text: 'R  packages/sync/sim/sim-files.test.ts\0packages/sync/sim/temp-files.test.ts\0',
        })
        const onto = parseStatus({
            text: 'R  src/temp-cache.ts\0src/cache.ts\0',
        })

        expect(scanChanges(away)).toEqual([])
        expect(scanChanges(onto)).toEqual([
            { path: 'src/temp-cache.ts', reason: 'a scratch file' },
        ])
    })

    test('tool output written over a tracked file is still a hit', () => {
        expect(
            scanChanges([
                { path: 'logs/build.log', change: 'modified' },
                { path: 'coverage/lcov.info', change: 'modified' },
            ])
        ).toEqual([
            {
                path: 'logs/build.log',
                reason: 'a log, backup, or merge leftover',
            },
            { path: 'coverage/lcov.info', reason: 'test tool output' },
        ])
    })
})
