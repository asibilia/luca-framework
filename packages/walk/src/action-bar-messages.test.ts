import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { DraftsSchema, type Drafts } from './drafts-file'
import { createFakeHost } from './testing/fake-host'
import { createPretendGitHub } from './testing/pretend-github'
import { testGit } from './testing/test-git'
import { makeCheckoutRepo } from './testing/walk-story'
import { createWalkApp } from './walk-app'

import { savePrivateStory } from '../../engine/src/story/story-store'
import { groupedStory } from '../../engine/src/story/testing/grouped-story'

/**
 * The map action bar's buttons (#809, spec #807 section 3): each
 * `{ type: 'button', id }` from the Map panel runs the same command as
 * the palette, through the same code.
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
    dir = await realpath(await mkdtemp(join(tmpdir(), 'luca-walk-action-bar-')))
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

const readSaved = async (): Promise<Drafts> =>
    DraftsSchema.parse(
        JSON.parse(
            await readFile(
                join(walk_dir, 'drafts/octocat/hello-world/pr-12.json'),
                'utf8'
            )
        )
    )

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
    return { app, host }
}

type Opened = Awaited<ReturnType<typeof openApp>>

const press = ({ app, id }: { app: Opened['app']; id: string }) =>
    app.panelMessage({ panel: 'map', message: { type: 'button', id } })

const progressOf = ({ host }: { host: Opened['host'] }) =>
    host.status_actions.find(({ id }) => id === 'progress')?.text

describe('the action bar panel messages (#809)', () => {
    test('with the walk on s3, previous_stop makes s2 current, and next_stop from s3 makes s4 current', async () => {
        const { app, host } = await openApp()
        await app.stopPicked({ stop_id: 's3' })

        await press({ app, id: 'previous_stop' })
        expect(progressOf({ host })).toBe('Stop 2 of 24')

        await app.stopPicked({ stop_id: 's3' })
        await press({ app, id: 'next_stop' })
        expect(progressOf({ host })).toBe('Stop 4 of 24')
    })

    test('before the walk starts, next_stop makes s1 the current stop', async () => {
        const { app, host } = await openApp()
        expect(progressOf({ host })).toBe('Walk: 24 stops')

        await press({ app, id: 'next_stop' })

        expect(progressOf({ host })).toBe('Stop 1 of 24')
    })

    test('before the walk starts, previous_stop makes s1 the current stop', async () => {
        const { app, host } = await openApp()
        expect(progressOf({ host })).toBe('Walk: 24 stops')

        await press({ app, id: 'previous_stop' })

        expect(progressOf({ host })).toBe('Stop 1 of 24')
    })

    test('comment_on_pull_request asks the same prompt as lucaWalk.commentOnPullRequest and keeps Looks fine as a pull request draft', async () => {
        const { app, host } = await openApp()
        host.answers.push(null)
        await app.run({ command: 'lucaWalk.commentOnPullRequest', args: [] })

        host.answers.push('Looks fine')
        await press({ app, id: 'comment_on_pull_request' })

        expect(host.prompts).toEqual(['Comment on #12', 'Comment on #12'])
        expect(
            (await readSaved()).comments.map(({ kind, body }) => ({
                kind,
                body,
            }))
        ).toEqual([{ kind: 'pull_request', body: 'Looks fine' }])
    })

    test('send_review asks the same first question as lucaWalk.sendReview', async () => {
        const { app, host } = await openApp()
        await app.run({ command: 'lucaWalk.sendReview', args: [] })
        const from_command = [...host.prompts]
        const picks_from_command = [...host.picks]
        expect(from_command).toHaveLength(1)
        host.prompts.length = 0
        host.picks.length = 0

        await press({ app, id: 'send_review' })

        expect(host.prompts).toEqual(from_command)
        expect(host.picks).toEqual(picks_from_command)
    })
})
