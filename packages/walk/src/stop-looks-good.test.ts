import {
    mkdir,
    mkdtemp,
    readFile,
    realpath,
    rm,
    stat,
    utimes,
    writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { DraftsSchema, type Drafts } from './drafts-file'
import { createFeedback } from './feedback'
import { statusBarActions } from './status-bar'
import { stopLooksGood } from './stop-actions'
import { createFakeHost } from './testing/fake-host'
import { attrOf, boxOf } from './testing/map-dom'
import { createPretendGitHub } from './testing/pretend-github'
import { testGit } from './testing/test-git'
import { makeCheckoutRepo } from './testing/walk-story'
import { createWalkApp } from './walk-app'

import { savePrivateStory } from '../../engine/src/story/story-store'
import { groupedStory } from '../../engine/src/story/testing/grouped-story'

/**
 * "This stop looks good" as a toggle (#808, spec #807 sections 1 and 4):
 * the command, `Feedback.clearLooksGood`, the `undo_looks_good` stop
 * action, `stopLooksGood`, the status bar's looks-good item and the redraw.
 */

const REPO = 'octocat/hello-world'
const REF = { repo: REPO, number: 12 }

const GROUPED = groupedStory()
const S24_FILES =
    GROUPED.stops
        .find(({ id }) => id === 's24')
        ?.changes.map(({ path }) => path) ?? []

const GROUPED_HEAD_FILES: Record<string, string> = Object.fromEntries(
    GROUPED.map.files.map(({ path }) => [path, `// ${path}\n`])
)

let dir = ''
let walk_dir = ''
let checkout = ''
let base_sha = ''
let head_sha = ''

beforeEach(async () => {
    dir = await realpath(await mkdtemp(join(tmpdir(), 'luca-walk-looks-good-')))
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

const draftsFile = () => join(walk_dir, 'drafts/octocat/hello-world/pr-12.json')

const readSaved = async (): Promise<Drafts> =>
    DraftsSchema.parse(JSON.parse(await readFile(draftsFile(), 'utf8')))

/** Writes a drafts file with `approved_files` before the app loads it. */
const writeApproved = async ({
    approved_files,
}: {
    approved_files: string[]
}) => {
    await mkdir(dirname(draftsFile()), { recursive: true })
    const drafts: Drafts = {
        schema_version: 1,
        comments: [],
        approved_files,
        walk: {
            current_stop_id: null,
            done_stop_ids: [],
            last_change_id: null,
        },
    }
    await writeFile(draftsFile(), JSON.stringify(drafts))
}

/** Moves the drafts file's mtime into the past and returns it. */
const ageDraftsFile = async (): Promise<number> => {
    const past = new Date(Date.now() - 60_000)
    await utimes(draftsFile(), past, past)
    return (await stat(draftsFile())).mtimeMs
}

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
    // onApprovedChanged redraws the Stops view, so its calls count those.
    let stops_shown = 0
    const showStopsBase = host.showStops
    host.showStops = async (view) => {
        stops_shown += 1
        await showStopsBase(view)
    }
    const app = createWalkApp({
        host,
        gh: github.gh,
        git: testGit,
        walk_dir,
        stories_dir,
        remote_url: () => join(dir, 'no-origin'),
    })
    await app.activated()
    stops_shown = 0
    return {
        app,
        host,
        stopsShown: () => stops_shown,
        resetStopsShown: () => {
            stops_shown = 0
        },
    }
}

const looksGoodItem = ({ host }: { host: ReturnType<typeof createFakeHost> }) =>
    host.status_actions.find(({ id }) => id === 'looks_good')

describe('the looks-good toggle (#808)', () => {
    test('with the walk on s3, the command with no argument marks src/g1/s3.ts, a second run clears it, and no message shows', async () => {
        const { app, host } = await openApp()
        await app.stopPicked({ stop_id: 's3' })

        await app.run({ command: 'lucaWalk.markStopLooksGood', args: [] })
        expect((await readSaved()).approved_files).toEqual(['src/g1/s3.ts'])

        await app.run({ command: 'lucaWalk.markStopLooksGood', args: [] })
        expect((await readSaved()).approved_files).toEqual([])
        expect(host.messages).toEqual([])
    })

    test('with 23 of the 24 files of s24 marked, the command on s24 marks the 24th and calls onApprovedChanged once', async () => {
        await writeApproved({ approved_files: S24_FILES.slice(0, 23) })
        const { app, host, stopsShown } = await openApp()

        await app.run({
            command: 'lucaWalk.markStopLooksGood',
            args: [{ stop_id: 's24' }],
        })

        const saved = await readSaved()
        expect(saved.approved_files.toSorted()).toEqual(S24_FILES.toSorted())
        expect(stopsShown()).toBe(1)
        expect(host.messages).toEqual([])
    })
})

describe('Feedback.clearLooksGood (#808)', () => {
    test('clears a marked path and saves, and returns changed false without saving or calling onApprovedChanged when the path was not marked', async () => {
        let approved_changed = 0
        const feedback = await createFeedback({
            host: createFakeHost({ workspace_folder: checkout }),
            git: testGit,
            walk_dir,
            ref: REF,
            checkout,
            base_sha,
            head_sha,
            github_threads: [],
            onApprovedChanged: async () => {
                approved_changed += 1
            },
        })
        await feedback.markLooksGood({
            paths: ['src/g1/s3.ts', 'src/g1/s4.ts'],
        })
        approved_changed = 0

        const cleared = await feedback.clearLooksGood({
            paths: ['src/g1/s3.ts'],
        })

        expect(cleared).toEqual({ changed: true })
        expect((await readSaved()).approved_files).toEqual(['src/g1/s4.ts'])
        expect(approved_changed).toBe(1)

        const before_mtime = await ageDraftsFile()
        const again = await feedback.clearLooksGood({
            paths: ['src/g1/s3.ts'],
        })

        expect(again).toEqual({ changed: false })
        expect((await stat(draftsFile())).mtimeMs).toBe(before_mtime)
        expect(approved_changed).toBe(1)
    })
})

describe('the undo_looks_good and mark_looks_good stop actions (#808)', () => {
    test('undo_looks_good on s3 removes src/g1/s3.ts from approved_files', async () => {
        const { app } = await openApp()
        await app.run({
            command: 'lucaWalk.markStopLooksGood',
            args: [{ stop_id: 's3' }],
        })
        expect((await readSaved()).approved_files).toEqual(['src/g1/s3.ts'])

        await app.panelMessage({
            panel: 'map',
            message: {
                type: 'stop_action',
                action: 'undo_looks_good',
                stop_id: 's3',
            },
        })

        expect((await readSaved()).approved_files).toEqual([])
    })

    test('undo_looks_good on s24 with 23 of its files marked removes all 23 and calls onApprovedChanged once', async () => {
        await writeApproved({ approved_files: S24_FILES.slice(0, 23) })
        const { app, host, stopsShown } = await openApp()

        await app.panelMessage({
            panel: 'map',
            message: {
                type: 'stop_action',
                action: 'undo_looks_good',
                stop_id: 's24',
            },
        })

        expect((await readSaved()).approved_files).toEqual([])
        expect(stopsShown()).toBe(1)
        expect(host.messages).toEqual([])
    })

    test('undo_looks_good on s24 with none of its files marked saves nothing, calls onApprovedChanged zero times and shows no message', async () => {
        await writeApproved({ approved_files: [] })
        const { app, host, stopsShown } = await openApp()
        const before_mtime = await ageDraftsFile()

        await app.panelMessage({
            panel: 'map',
            message: {
                type: 'stop_action',
                action: 'undo_looks_good',
                stop_id: 's24',
            },
        })

        expect((await stat(draftsFile())).mtimeMs).toBe(before_mtime)
        expect(stopsShown()).toBe(0)
        expect(host.messages).toEqual([])
    })

    test('mark_looks_good on s3 when src/g1/s3.ts is already marked keeps it marked and shows no message', async () => {
        const { app, host } = await openApp()
        const mark = {
            type: 'stop_action',
            action: 'mark_looks_good',
            stop_id: 's3',
        }
        await app.panelMessage({ panel: 'map', message: mark })
        expect((await readSaved()).approved_files).toEqual(['src/g1/s3.ts'])

        await app.panelMessage({ panel: 'map', message: mark })

        expect((await readSaved()).approved_files).toEqual(['src/g1/s3.ts'])
        expect(host.messages).toEqual([])
    })
})

describe('stopLooksGood (#808)', () => {
    test('is false with no paths, true when every path is marked, and false when one is not', () => {
        expect(stopLooksGood({ paths: [], approved_files: [] })).toBe(false)
        expect(
            stopLooksGood({ paths: ['a.ts'], approved_files: ['a.ts'] })
        ).toBe(true)
        expect(
            stopLooksGood({ paths: ['a.ts', 'b.ts'], approved_files: ['a.ts'] })
        ).toBe(false)
    })
})

describe('the status bar looks-good item (#808)', () => {
    test('with the walk on s3 looking good it reads Looks good with the undo tooltip, and after the toggle clears it reads This stop looks good', async () => {
        const { app, host } = await openApp()
        await app.stopPicked({ stop_id: 's3' })

        await app.run({ command: 'lucaWalk.markStopLooksGood', args: [] })
        expect(looksGoodItem({ host })).toEqual({
            id: 'looks_good',
            text: '$(pass-filled) Looks good',
            tooltip: 'Every file in this stop looks good. Click to undo.',
            command: 'lucaWalk.markStopLooksGood',
        })

        await app.run({ command: 'lucaWalk.markStopLooksGood', args: [] })
        expect(looksGoodItem({ host })?.text).toBe(
            '$(check) This stop looks good'
        )
    })

    test('statusBarActions with no current stop and no looks_good gives This stop looks good with its mark tooltip', () => {
        const stop_ids = GROUPED.stops.map(({ id }) => id)
        const item = statusBarActions({
            state: {
                current_stop_id: null,
                done_stop_ids: [],
                to_walk_stop_ids: stop_ids,
                stop_ids,
            },
            has_story: true,
        }).find(({ id }) => id === 'looks_good')

        expect(item?.text).toBe('$(check) This stop looks good')
        expect(item?.tooltip).toBe(
            'Mark every file in the current stop as looking good'
        )
    })
})

describe('the map redraw after a toggle (#808)', () => {
    test('with the map open, one toggle refreshes the map once and box s3 gets the new data-looks-good value', async () => {
        const { app, host } = await openApp()
        await app.run({ command: 'lucaWalk.showMap', args: [] })
        await app.stopPicked({ stop_id: 's3' })
        host.refreshed.length = 0

        await app.run({ command: 'lucaWalk.markStopLooksGood', args: [] })

        expect(host.refreshed).toHaveLength(1)
        expect(host.refreshed[0]?.id).toBe('map')
        const marked = boxOf({
            html: host.refreshed[0]?.html ?? '',
            stop_id: 's3',
        })
        expect(
            attrOf({ attrs: marked?.attrs ?? '', name: 'data-looks-good' })
        ).toBe('true')

        await app.run({ command: 'lucaWalk.markStopLooksGood', args: [] })

        expect(host.refreshed).toHaveLength(2)
        const cleared = boxOf({
            html: host.refreshed[1]?.html ?? '',
            stop_id: 's3',
        })
        expect(cleared).toBeDefined()
        expect(
            attrOf({ attrs: cleared?.attrs ?? '', name: 'data-looks-good' })
        ).toBeNull()
    })
})
