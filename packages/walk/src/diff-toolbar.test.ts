import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { editorLines, linesText } from './diff-toolbar'
import { DraftsSchema } from './drafts-file'
import { createFakeHost, type FakeEditor } from './testing/fake-host'
import { createPretendGitHub } from './testing/pretend-github'
import { testGit } from './testing/test-git'
import { makeCheckoutRepo, storyOf, type StopAt } from './testing/walk-story'
import { createWalkApp } from './walk-app'

import type { Story } from '../../engine/src/story/story-schema'
import { savePrivateStory } from '../../engine/src/story/story-store'
import { groupedStory } from '../../engine/src/story/testing/grouped-story'

/**
 * The toolbar on the current stop's diff (#810, spec #807 section 5):
 * CodeLens items above the change the cursor is in, shown only on the
 * head side of the current stop's files.
 */

const REPO = 'octocat/hello-world'

const GROUPED_HEAD_FILES: Record<string, string> = Object.fromEntries(
    groupedStory().map.files.map(({ path }) => [path, `// ${path}\n`])
)

const fifty = (tag: string) =>
    Array.from({ length: 50 }, (_, at) => `${tag} ${at + 1}\n`).join('')

let dir = ''
let walk_dir = ''
let checkout = ''
let base_sha = ''
let head_sha = ''

beforeEach(async () => {
    dir = await realpath(await mkdtemp(join(tmpdir(), 'luca-walk-toolbar-')))
    walk_dir = join(dir, 'walk')
    checkout = join(walk_dir, 'checkouts', 'octocat', 'hello-world', 'pr-12')
})

afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
})

/** Makes the checkout of #12 with `base` and `head`, and origin/main at the base. */
const makeCheckout = async ({
    base,
    head,
}: {
    base: Record<string, string>
    head: Record<string, string>
}) => {
    const made = await makeCheckoutRepo({ folder: checkout, base, head })
    base_sha = made.base_sha
    head_sha = made.head_sha
    await testGit({
        args: ['update-ref', 'refs/remotes/origin/main', base_sha],
        cwd: checkout,
    })
}

/** An app on the checkout, activated, with `story` saved unless null. */
const openApp = async ({ story }: { story: Story | null }) => {
    const stories_dir = join(dir, 'stories')
    if (story !== null) await savePrivateStory({ stories_dir, story })
    const github = createPretendGitHub({
        login: 'octocat',
        pulls: [
            {
                repo: REPO,
                number: 12,
                title: 'Grouped flow',
                author: 'octocat',
                base_ref: 'main',
                head_sha,
                state: 'OPEN',
                labels: [],
                comments: [],
            },
        ],
    })
    const host = createFakeHost({ workspace_folder: checkout })
    const app = createWalkApp({
        host,
        gh: github.gh,
        git: testGit,
        walk_dir,
        stories_dir,
        remote_url: () => join(dir, 'no-origin'),
    })
    await app.activated()
    const run = (command: string) => app.run({ command, args: [] })
    return { app, host, run }
}

/** The grouped story's checkout and app, with no walk started. */
const openGrouped = async () => {
    await makeCheckout({
        base: { 'README.md': 'base\n' },
        head: { 'README.md': 'base\n', ...GROUPED_HEAD_FILES },
    })
    return openApp({
        story: {
            ...groupedStory(),
            repo: REPO,
            pr_url: `https://github.com/${REPO}/pull/12`,
            base_sha,
            head_sha,
        },
    })
}

/**
 * A one-stop story `s1` of `changes` on `src/two.ts`, walked to `s1`;
 * `end_lines` sets a change's last line (else its line plus 2).
 */
const openTwoChanges = async ({
    changes,
    end_lines = {},
}: {
    changes: StopAt['changes']
    end_lines?: Record<string, number>
}) => {
    await makeCheckout({
        base: { 'src/two.ts': fifty('old') },
        head: { 'src/two.ts': fifty('new') },
    })
    const built = storyOf({
        repo: REPO,
        base_sha,
        head_sha,
        stops: [{ id: 's1', title: 'Two changes', changes }],
    })
    const opened = await openApp({
        story: {
            ...built,
            stops: built.stops.map((stop) => ({
                ...stop,
                changes: stop.changes.map((change) => ({
                    ...change,
                    end_line: end_lines[change.id] ?? change.end_line,
                })),
            })),
        },
    })
    await opened.app.stopPicked({ stop_id: 's1' })
    return opened
}

const fileUri = (path: string) => pathToFileURL(join(checkout, path)).href

const at = ({
    path,
    start_line,
    end_line = start_line,
    has_selection = false,
}: {
    path: string
    start_line: number
    end_line?: number
    has_selection?: boolean
}): FakeEditor => ({
    uri: fileUri(path),
    start_line,
    end_line,
    has_selection,
})

type Opened = Awaited<ReturnType<typeof openApp>>

const itemOf = ({ host, id }: { host: Opened['host']; id: string }) =>
    host.diff_toolbar?.items.find((item) => item.id === id)

describe('editorLines and linesText (#810)', () => {
    test('editorLines makes VS Code selections 1-based and drops a last line selected only at character 0', () => {
        expect(
            editorLines({
                start: { line: 4, character: 0 },
                end: { line: 6, character: 0 },
                is_empty: false,
            })
        ).toEqual({ start_line: 5, end_line: 6, has_selection: true })
        expect(
            editorLines({
                start: { line: 4, character: 0 },
                end: { line: 5, character: 0 },
                is_empty: false,
            })
        ).toEqual({ start_line: 5, end_line: 5, has_selection: true })
        expect(
            editorLines({
                start: { line: 4, character: 2 },
                end: { line: 4, character: 2 },
                is_empty: true,
            })
        ).toEqual({ start_line: 5, end_line: 5, has_selection: false })
    })

    test('linesText names a span with an en dash and one line alone', () => {
        expect(linesText({ start_line: 5, end_line: 6 })).toBe('lines 5–6')
        expect(linesText({ start_line: 5, end_line: 5 })).toBe('line 5')
    })
})

describe('the diff toolbar (#810)', () => {
    test('on s3 with lines 5 to 6 of src/g1/s3.ts selected, the toolbar is on the editor at line 1 with the six items in order', async () => {
        const { app, host } = await openGrouped()
        await app.stopPicked({ stop_id: 's3' })
        host.active_editor = at({
            path: 'src/g1/s3.ts',
            start_line: 5,
            end_line: 6,
            has_selection: true,
        })

        await app.editorChanged()

        expect(host.diff_toolbar?.uri).toBe(fileUri('src/g1/s3.ts'))
        expect(host.diff_toolbar?.line).toBe(1)
        expect(host.diff_toolbar?.items.map(({ id }) => id)).toEqual([
            'previous_stop',
            'next_stop',
            'looks_good',
            'comment_lines',
            'suggest_change',
            'comment_file',
        ])
    })

    test('the six items have their texts and commands', async () => {
        const { app, host } = await openGrouped()
        await app.stopPicked({ stop_id: 's3' })
        host.active_editor = at({
            path: 'src/g1/s3.ts',
            start_line: 5,
            end_line: 6,
            has_selection: true,
        })

        await app.editorChanged()

        expect(
            host.diff_toolbar?.items.map(({ text, command }) => [text, command])
        ).toEqual([
            ['$(chevron-left)', 'lucaWalk.previousStop'],
            ['$(chevron-right)', 'lucaWalk.nextStop'],
            ['$(check) Looks good', 'lucaWalk.markStopLooksGood'],
            ['$(comment) Comment on lines 5–6', 'lucaWalk.commentOnLines'],
            ['$(diff) Suggest a change', 'lucaWalk.suggestChange'],
            ['$(file) Comment on file', 'lucaWalk.commentOnFile'],
        ])
    })

    test('the comment item says a line with no selection and leaves out Suggest, names one selected line, and orders a backwards span', async () => {
        const { app, host } = await openGrouped()
        await app.stopPicked({ stop_id: 's3' })
        const textOf = () => itemOf({ host, id: 'comment_lines' })?.text

        host.active_editor = at({ path: 'src/g1/s3.ts', start_line: 5 })
        await app.editorChanged()
        expect(textOf()).toBe('$(comment) Comment on a line')
        expect(itemOf({ host, id: 'suggest_change' })).toBeUndefined()

        host.active_editor = at({
            path: 'src/g1/s3.ts',
            start_line: 5,
            has_selection: true,
        })
        await app.editorChanged()
        expect(textOf()).toBe('$(comment) Comment on line 5')
        expect(itemOf({ host, id: 'suggest_change' })).toBeDefined()

        host.active_editor = at({
            path: 'src/g1/s3.ts',
            start_line: 6,
            end_line: 5,
            has_selection: true,
        })
        await app.editorChanged()
        expect(textOf()).toBe('$(comment) Comment on lines 5–6')
    })

    test('the toolbar is shown again only when it changes', async () => {
        const { app, host } = await openGrouped()
        await app.stopPicked({ stop_id: 's3' })
        host.active_editor = at({
            path: 'src/g1/s3.ts',
            start_line: 5,
            end_line: 6,
            has_selection: true,
        })
        const before = host.diff_toolbar_calls

        await app.editorChanged()
        await app.editorChanged()
        expect(host.diff_toolbar_calls).toBe(before + 1)

        host.active_editor = at({
            path: 'src/g1/s3.ts',
            start_line: 5,
            has_selection: true,
        })
        await app.editorChanged()
        expect(host.diff_toolbar_calls).toBe(before + 2)
    })

    test('on a stop that looks good the item says so, and the toggle that clears it redraws the toolbar', async () => {
        const { app, host, run } = await openGrouped()
        await app.stopPicked({ stop_id: 's3' })
        await run('lucaWalk.markStopLooksGood')
        host.active_editor = at({ path: 'src/g1/s3.ts', start_line: 5 })

        await app.editorChanged()
        expect(itemOf({ host, id: 'looks_good' })).toMatchObject({
            text: '$(pass-filled) Looks good',
            tooltip: 'Every file in this stop looks good. Click to undo.',
        })

        await run('lucaWalk.markStopLooksGood')
        expect(itemOf({ host, id: 'looks_good' })?.text).toBe(
            '$(check) Looks good'
        )
    })

    test('the toolbar is null on another stop file, on the base side, and with no walk or browse', async () => {
        const { app, host } = await openGrouped()
        host.active_editor = at({ path: 'src/g1/s3.ts', start_line: 5 })
        await app.editorChanged()
        expect(host.diff_toolbar).toBeNull()

        await app.stopPicked({ stop_id: 's3' })
        await app.editorChanged()
        expect(host.diff_toolbar).not.toBeNull()
        host.active_editor = at({ path: 'src/g1/s4.ts', start_line: 5 })
        await app.editorChanged()
        expect(host.diff_toolbar).toBeNull()

        host.active_editor = at({ path: 'src/g1/s3.ts', start_line: 5 })
        await app.editorChanged()
        expect(host.diff_toolbar).not.toBeNull()
        host.active_editor = {
            uri: `luca-walk-base:/src/g1/s3.ts?sha=${base_sha}`,
            start_line: 5,
            end_line: 5,
        }
        await app.editorChanged()
        expect(host.diff_toolbar).toBeNull()
    })

    test('the toolbar sits on the head-side change holding the cursor, else the last one above it, else the first', async () => {
        const { app, host } = await openTwoChanges({
            changes: [
                { id: 'c1', path: 'src/two.ts', line: 10 },
                { id: 'c2', path: 'src/two.ts', line: 40 },
            ],
            end_lines: { c2: 45 },
        })
        const lineAt = async (cursor: number) => {
            host.active_editor = at({ path: 'src/two.ts', start_line: cursor })
            await app.editorChanged()
            return host.diff_toolbar?.line
        }

        expect(await lineAt(42)).toBe(40)
        expect(await lineAt(20)).toBe(10)
        expect(await lineAt(3)).toBe(10)
    })

    test('a base-side change never holds the toolbar', async () => {
        const { app, host } = await openTwoChanges({
            changes: [
                { id: 'c1', path: 'src/two.ts', line: 2, side: 'base' },
                { id: 'c2', path: 'src/two.ts', line: 10 },
            ],
        })
        host.active_editor = at({ path: 'src/two.ts', start_line: 2 })

        await app.editorChanged()

        expect(host.diff_toolbar?.line).toBe(10)
    })

    test('in the plain-diff browse the toolbar is on line 1 of the current file, and its Looks good marks that file', async () => {
        await makeCheckout({
            base: { 'README.md': 'base\n' },
            head: { 'README.md': 'base\n', ...GROUPED_HEAD_FILES },
        })
        const { app, host } = await openApp({ story: null })
        await app.panelMessage({
            panel: 'summary',
            message: { type: 'button', id: 'browse_diff' },
        })
        await app.stopPicked({ stop_id: 'src/g1/s3.ts' })
        host.active_editor = at({ path: 'src/g1/s3.ts', start_line: 1 })

        await app.editorChanged()
        expect(host.diff_toolbar?.line).toBe(1)

        await app.run({
            command: itemOf({ host, id: 'looks_good' })?.command ?? '',
            args: [],
        })
        const saved = DraftsSchema.parse(
            JSON.parse(
                await readFile(
                    join(walk_dir, 'drafts/octocat/hello-world/pr-12.json'),
                    'utf8'
                )
            )
        )
        expect(saved.approved_files).toContain('src/g1/s3.ts')
    })

    test('after All 24 stops walked the toolbar still shows on a head-side file of s24', async () => {
        const { app, host, run } = await openGrouped()
        await run('lucaWalk.startWalk')
        for (let step = 0; step < 24; step += 1) {
            await run('lucaWalk.nextStop')
        }
        expect(
            host.status_actions.find(({ id }) => id === 'progress')?.text
        ).toBe('All 24 stops walked')
        host.active_editor = at({ path: 'src/loose/file-01.ts', start_line: 1 })

        await app.editorChanged()

        expect(host.diff_toolbar?.line).toBe(1)
        expect(host.diff_toolbar?.items[0]).toMatchObject({
            id: 'previous_stop',
            text: '$(chevron-left)',
        })
    })

    test('Next from s3 to s4 with the editor still on src/g1/s3.ts takes the toolbar away', async () => {
        const { app, host, run } = await openGrouped()
        await app.stopPicked({ stop_id: 's3' })
        host.active_editor = at({ path: 'src/g1/s3.ts', start_line: 5 })
        await app.editorChanged()
        expect(host.diff_toolbar).not.toBeNull()

        await run('lucaWalk.nextStop')

        expect(host.diff_toolbar).toBeNull()
    })
})
