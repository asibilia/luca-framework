import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { DraftsSchema, type Drafts } from './drafts-file'
import { createFakeHost } from './testing/fake-host'
import { createPretendGitHub } from './testing/pretend-github'
import { testGit } from './testing/test-git'
import { makeCheckoutRepo } from './testing/walk-story'
import { createWalkApp, WALK_COMMANDS } from './walk-app'

import { savePrivateStory } from '../../engine/src/story/story-store'
import { groupedStory } from '../../engine/src/story/testing/grouped-story'

/**
 * `Comment on the selected lines` (#810, spec #807 section 5): the diff
 * toolbar's comment button asks in an input box and keeps a line draft
 * on the selected lines, like a gutter comment.
 */

const REPO = 'octocat/hello-world'

const GROUPED_HEAD_FILES: Record<string, string> = Object.fromEntries(
    groupedStory().map.files.map(({ path }) => [path, `// ${path}\n`])
)

let dir = ''
let walk_dir = ''
let checkout = ''
let base_sha = ''
let head_sha = ''

beforeEach(async () => {
    dir = await realpath(await mkdtemp(join(tmpdir(), 'luca-walk-lines-')))
    walk_dir = join(dir, 'walk')
    checkout = join(walk_dir, 'checkouts', 'octocat', 'hello-world', 'pr-12')
    const made = await makeCheckoutRepo({
        folder: checkout,
        base: { 'README.md': 'base\n' },
        head: { 'README.md': 'base\n', ...GROUPED_HEAD_FILES },
    })
    base_sha = made.base_sha
    head_sha = made.head_sha
    await testGit({
        args: ['update-ref', 'refs/remotes/origin/main', base_sha],
        cwd: checkout,
    })
})

afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
})

const s3Uri = () => pathToFileURL(join(checkout, 'src/g1/s3.ts')).href

/** The drafts file, or none when nothing was kept. */
const readSaved = async (): Promise<Drafts | null> =>
    readFile(join(walk_dir, 'drafts/octocat/hello-world/pr-12.json'), 'utf8')
        .then((text) => DraftsSchema.parse(JSON.parse(text)))
        .catch(() => null)

const openApp = async () => {
    const stories_dir = join(dir, 'stories')
    await savePrivateStory({
        stories_dir,
        story: {
            ...groupedStory(),
            repo: REPO,
            pr_url: `https://github.com/${REPO}/pull/12`,
            base_sha,
            head_sha,
        },
    })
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

describe('Comment on the selected lines (#810)', () => {
    test('with lines 5 to 6 selected it asks for those lines and keeps a head-side line draft shown as a Draft thread', async () => {
        const { host, run } = await openApp()
        host.active_editor = {
            uri: s3Uri(),
            start_line: 5,
            end_line: 6,
            has_selection: true,
        }
        host.answers.push('Check this')

        await run('lucaWalk.commentOnLines')

        expect(host.prompts).toEqual(['Comment on lines 5–6 of src/g1/s3.ts'])
        expect((await readSaved())?.comments).toEqual([
            expect.objectContaining({
                kind: 'line',
                path: 'src/g1/s3.ts',
                side: 'head',
                start_line: 5,
                end_line: 6,
                body: 'Check this',
            }),
        ])
        expect(host.threads).toEqual([
            expect.objectContaining({
                uri: s3Uri(),
                start_line: 5,
                end_line: 6,
                label: 'Draft',
                comments: [expect.objectContaining({ body: 'Check this' })],
            }),
        ])
    })

    test("with no selection it asks for the cursor's line and keeps the draft on that line only", async () => {
        const { host, run } = await openApp()
        host.active_editor = {
            uri: s3Uri(),
            start_line: 5,
            end_line: 5,
            has_selection: false,
        }
        host.answers.push('Check this')

        await run('lucaWalk.commentOnLines')

        expect(host.prompts).toEqual(['Comment on line 5 of src/g1/s3.ts'])
        expect(
            (await readSaved())?.comments.map(({ start_line, end_line }) => [
                start_line,
                end_line,
            ])
        ).toEqual([[5, 5]])
    })

    test('a cancelled or empty answer keeps no draft', async () => {
        const { host, run } = await openApp()
        host.active_editor = { uri: s3Uri(), start_line: 5, end_line: 5 }
        host.answers.push(null, '   ')

        await run('lucaWalk.commentOnLines')
        await run('lucaWalk.commentOnLines')

        expect(host.prompts).toEqual([
            'Comment on line 5 of src/g1/s3.ts',
            'Comment on line 5 of src/g1/s3.ts',
        ])
        expect((await readSaved())?.comments ?? []).toEqual([])
        expect(host.threads).toEqual([])
    })

    test('with no file of the pull request open it shows the same error as Comment on this file and keeps no draft', async () => {
        const { host, run } = await openApp()
        await run('lucaWalk.commentOnFile')
        const from_file = host.messages.filter(({ kind }) => kind === 'error')
        expect(from_file).toEqual([
            { kind: 'error', text: 'Open a file of #12 first.' },
        ])
        host.messages.length = 0

        await run('lucaWalk.commentOnLines')

        expect(host.messages).toEqual(from_file)
        expect(host.prompts).toEqual([])
        expect((await readSaved())?.comments ?? []).toEqual([])
    })
})

describe('the feature map page for the diff toolbar (#810)', () => {
    test('the walk page feedback section lists diff-toolbar.test.ts and comment-on-lines.test.ts and names the lucaWalk.commentOnLines command', async () => {
        const page = await readFile(
            join(import.meta.dir, '../../../docs/feature-map/walk.md'),
            'utf8'
        )
        const feedback = page
            .split('\n## ')
            .find((part) => part.startsWith('Feedback kept until it is sent\n'))

        expect(feedback).toContain('- `packages/walk/src/diff-toolbar.test.ts`')
        expect(feedback).toContain(
            '- `packages/walk/src/comment-on-lines.test.ts`'
        )
        expect(feedback).toContain('`Comment on the selected lines`')
        expect(WALK_COMMANDS).toContain('lucaWalk.commentOnLines')
    })
})
