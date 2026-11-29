import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { createFakeHost } from './testing/fake-host'
import { findElements } from './testing/map-dom'
import { runPageScript } from './testing/page-script'
import { createPretendGitHub } from './testing/pretend-github'
import { testGit } from './testing/test-git'
import { makeCheckoutRepo, storyOf } from './testing/walk-story'
import { createWalkApp } from './walk-app'

import { savePrivateStory } from '../../engine/src/story/story-store'

/**
 * A click on the map's action bar, through the page's real script (spec
 * #807 section 3, PR #811 review): `This stop looks good` must post a
 * `stop_action`, mark the stop, and redraw the map with `✓ Looks good`.
 */

const REPO = 'octocat/hello-world'

let dir = ''

beforeEach(async () => {
    dir = await realpath(await mkdtemp(join(tmpdir(), 'luca-walk-bar-click-')))
})

afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
})

const openMap = async () => {
    const walk_dir = join(dir, 'walk')
    const stories_dir = join(dir, 'stories')
    const checkout = join(
        walk_dir,
        'checkouts',
        'octocat',
        'hello-world',
        'pr-12'
    )
    const { base_sha, head_sha } = await makeCheckoutRepo({
        folder: checkout,
        base: { 'src/a.ts': 'a\n', 'src/b.ts': 'b\n' },
        head: { 'src/a.ts': 'a1\na2\n', 'src/b.ts': 'b1\nb2\n' },
    })
    await savePrivateStory({
        stories_dir,
        story: storyOf({
            repo: REPO,
            base_sha,
            head_sha,
            stops: [
                {
                    id: 's1',
                    title: 'First stop',
                    changes: [{ id: 'c1', path: 'src/a.ts', line: 1 }],
                },
                {
                    id: 's2',
                    title: 'Second stop',
                    changes: [{ id: 'c2', path: 'src/b.ts', line: 1 }],
                },
            ],
        }),
    })
    const github = createPretendGitHub({
        login: 'octocat',
        pulls: [
            {
                repo: REPO,
                number: 12,
                title: 'Click the bar',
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
    await app.run({ command: 'lucaWalk.showMap', args: [] })
    await app.run({ command: 'lucaWalk.startWalk', args: [] })
    return { app, host }
}

const mapNow = (host: ReturnType<typeof createFakeHost>): string =>
    host.refreshed.at(-1)?.html ?? host.panels.map?.html ?? ''

const toggleOf = ({ html }: { html: string }) =>
    findElements({
        html,
        where: ({ attrs }) => attrs.includes('data-stop-action='),
    }).map(({ attrs, html: el }) => ({ attrs, html: el }))

describe("the map action bar's buttons, clicked through the page script (#807)", () => {
    test('clicking This stop looks good on s1 posts mark_looks_good, and the redrawn map shows ✓ Looks good and Undo', async () => {
        const { app, host } = await openMap()
        const [toggle] = toggleOf({ html: mapNow(host) })
        expect(toggle?.html).toContain('This stop looks good')

        const page = runPageScript({ html: mapNow(host) })
        page.click({ attrs: toggle?.attrs ?? '' })
        expect(page.posted).toEqual([
            { type: 'stop_action', action: 'mark_looks_good', stop_id: 's1' },
        ])

        for (const message of page.posted) {
            await app.panelMessage({ panel: 'map', message })
        }
        const redrawn = toggleOf({ html: mapNow(host) })
        expect(redrawn.slice(0, 2).map(({ html }) => html)).toEqual([
            expect.stringContaining('✓ Looks good'),
            expect.stringContaining('Undo'),
        ])
    })

    test('clicking Next stop in the bar posts one button message for next_stop', async () => {
        const { host } = await openMap()
        const page = runPageScript({ html: mapNow(host) })
        page.click({ attrs: 'data-id="next_stop"' })
        expect(page.posted).toEqual([{ type: 'button', id: 'next_stop' }])
    })
})
