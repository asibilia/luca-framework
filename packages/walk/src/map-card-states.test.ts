import { describe, expect, test } from 'bun:test'

import type { DraftComment } from './drafts-file'
import type { GitHubThread } from './github-conversation'
import { mapHtml, type MapWalkState } from './map-html'
import { groupedLineCounts } from './testing/grouped-line-counts'
import { htmlButtons, htmlText } from './testing/html-text'
import { attrOf, boxOf, findElements, panelOf } from './testing/map-dom'

import { groupedStory } from '../../engine/src/story/testing/grouped-story'

/**
 * The map's card states (#808, spec #807 section 2): `data-looks-good`,
 * `data-has-drafts`, the `data-pill` row, and the side panel's looks-good
 * buttons.
 */

const renderGrouped = ({
    state,
    approved_files = [],
    drafts = [],
    github_threads = [],
}: {
    state?: Partial<MapWalkState>
    approved_files?: string[]
    drafts?: DraftComment[]
    github_threads?: GitHubThread[]
} = {}) => {
    const story = groupedStory()
    const all_ids = story.stops.map(({ id }) => id)
    return mapHtml({
        story,
        line_counts: groupedLineCounts(),
        state: {
            current_stop_id: null,
            done_stop_ids: [],
            to_walk_stop_ids: all_ids,
            ...state,
        },
        approved_files,
        drafts,
        github_threads,
    })
}

const lineDraft = ({ path }: { path: string }): DraftComment => ({
    id: `d-${path}`,
    kind: 'line',
    path,
    side: 'head',
    start_line: 1,
    end_line: 1,
    body: 'Check this line.',
})

/** The box's pills, in order, as `{ pill, text }`. */
const pillsOf = ({ html, stop_id }: { html: string; stop_id: string }) =>
    findElements({
        html: boxOf({ html, stop_id })?.html ?? '',
        where: (el) => attrOf({ attrs: el.attrs, name: 'data-pill' }) !== null,
    }).map((el) => ({
        pill: attrOf({ attrs: el.attrs, name: 'data-pill' }),
        text: htmlText({ html: el.html }),
    }))

/** The box's attribute `name`, or null. */
const boxAttr = ({
    html,
    stop_id,
    name,
}: {
    html: string
    stop_id: string
    name: string
}) => attrOf({ attrs: boxOf({ html, stop_id })?.attrs ?? '', name })

/** The panel's buttons as `{ text, action, stop_id }`. */
const panelButtons = ({ html, stop_id }: { html: string; stop_id: string }) =>
    findElements({
        html: panelOf({ html, stop_id })?.html ?? '',
        where: (el) => el.tag.toLowerCase() === 'button',
    }).map((el) => ({
        text: htmlText({ html: el.html }),
        action: attrOf({ attrs: el.attrs, name: 'data-stop-action' }),
        stop_id: attrOf({ attrs: el.attrs, name: 'data-stop-id' }),
    }))

describe('the map card states (#808)', () => {
    test('with src/g1/s3.ts looking good, only box s3 has data-looks-good="true" and a looks_good pill reading ✓ Looks good', () => {
        const html = renderGrouped({ approved_files: ['src/g1/s3.ts'] })
        const looks_good_boxes = findElements({
            html,
            where: (el) =>
                attrOf({ attrs: el.attrs, name: 'data-state' }) !== null &&
                attrOf({ attrs: el.attrs, name: 'data-looks-good' }) !== null,
        }).map((el) => attrOf({ attrs: el.attrs, name: 'data-stop-id' }))

        expect(boxAttr({ html, stop_id: 's3', name: 'data-looks-good' })).toBe(
            'true'
        )
        expect(pillsOf({ html, stop_id: 's3' })).toContainEqual({
            pill: 'looks_good',
            text: '✓ Looks good',
        })
        expect(looks_good_boxes).toEqual(['s3'])
    })

    test('with one line draft on src/g1/s2.ts, box s2 has data-has-drafts="true" and a drafts pill reading 1 draft, shown once', () => {
        const html = renderGrouped({
            drafts: [lineDraft({ path: 'src/g1/s2.ts' })],
        })
        const box_text = htmlText({
            html: boxOf({ html, stop_id: 's2' })?.html ?? '',
        })

        expect(boxAttr({ html, stop_id: 's2', name: 'data-has-drafts' })).toBe(
            'true'
        )
        expect(pillsOf({ html, stop_id: 's2' })).toContainEqual({
            pill: 'drafts',
            text: '1 draft',
        })
        expect(box_text.split('1 draft')).toHaveLength(2)
    })

    test('with one line draft and one thread on src/g1/s2.ts, the rest of box s2 outside its pills reads 1 thread and holds no draft text', () => {
        const html = renderGrouped({
            drafts: [lineDraft({ path: 'src/g1/s2.ts' })],
            github_threads: [
                {
                    path: 'src/g1/s2.ts',
                    side: 'head',
                    start_line: 1,
                    end_line: 1,
                    comments: [{ author: 'octocat', body: 'Looks solid.' }],
                },
            ],
        })
        const box_html = boxOf({ html, stop_id: 's2' })?.html ?? ''
        const pill_htmls = findElements({
            html: box_html,
            where: (el) =>
                attrOf({ attrs: el.attrs, name: 'data-pill' }) !== null,
        }).map((el) => el.html)
        const without_pills = pill_htmls.reduce(
            (rest, pill) => rest.replace(pill, ''),
            box_html
        )
        const rest_text = htmlText({ html: without_pills })

        expect(pill_htmls).toHaveLength(1)
        expect(rest_text).toContain('1 thread')
        expect(rest_text).not.toMatch(/draft/i)
    })

    test('with s1 and s2 done and s3 current, s1 has a Walked pill, s3 a You are here pill, and s4 no pill', () => {
        const html = renderGrouped({
            state: { current_stop_id: 's3', done_stop_ids: ['s1', 's2'] },
        })

        expect(pillsOf({ html, stop_id: 's1' })).toEqual([
            { pill: 'walked', text: 'Walked' },
        ])
        expect(pillsOf({ html, stop_id: 's3' })).toEqual([
            { pill: 'here', text: 'You are here' },
        ])
        expect(pillsOf({ html, stop_id: 's4' })).toEqual([])
    })

    test('box s6 has a Look here pill, and with s6 current and looking good its pills are here, look, looks_good in order', () => {
        const before = renderGrouped()
        const current_good = renderGrouped({
            state: { current_stop_id: 's6' },
            approved_files: ['src/g1/s6.ts'],
        })

        expect(pillsOf({ html: before, stop_id: 's6' })).toContainEqual({
            pill: 'look',
            text: 'Look here',
        })
        expect(
            pillsOf({ html: current_good, stop_id: 's6' }).map(
                ({ pill }) => pill
            )
        ).toEqual(['here', 'look', 'looks_good'])
    })

    test('a done stop that looks good and a done stop with a draft have no Walked pill', () => {
        const html = renderGrouped({
            state: { current_stop_id: 's3', done_stop_ids: ['s1', 's2'] },
            approved_files: ['src/g1/s1.ts'],
            drafts: [lineDraft({ path: 'src/g1/s2.ts' })],
        })
        const s1_pills = pillsOf({ html, stop_id: 's1' }).map(
            ({ pill }) => pill
        )
        const s2_pills = pillsOf({ html, stop_id: 's2' }).map(
            ({ pill }) => pill
        )

        expect(s1_pills).toContain('looks_good')
        expect(s1_pills).not.toContain('walked')
        expect(s2_pills).toContain('drafts')
        expect(s2_pills).not.toContain('walked')
    })

    test('with s3 current and looking good, box s3 has both the You are here pill and the ✓ Looks good pill', () => {
        const html = renderGrouped({
            state: { current_stop_id: 's3' },
            approved_files: ['src/g1/s3.ts'],
        })
        const pills = pillsOf({ html, stop_id: 's3' })

        expect(pills).toContainEqual({ pill: 'here', text: 'You are here' })
        expect(pills).toContainEqual({
            pill: 'looks_good',
            text: '✓ Looks good',
        })
    })
})

describe('the side panel looks-good buttons (#808)', () => {
    test('when s3 looks good its panel has ✓ Looks good and Undo, both undo_looks_good on s3, and no This stop looks good; otherwise it has This stop looks good', () => {
        const good = renderGrouped({ approved_files: ['src/g1/s3.ts'] })
        const plain = renderGrouped()
        const good_buttons = panelButtons({ html: good, stop_id: 's3' })

        expect(good_buttons).toContainEqual({
            text: '✓ Looks good',
            action: 'undo_looks_good',
            stop_id: 's3',
        })
        expect(good_buttons).toContainEqual({
            text: 'Undo',
            action: 'undo_looks_good',
            stop_id: 's3',
        })
        expect(
            htmlButtons({
                html: panelOf({ html: good, stop_id: 's3' })?.html ?? '',
            })
        ).not.toContain('This stop looks good')
        expect(panelButtons({ html: plain, stop_id: 's3' })).toContainEqual({
            text: 'This stop looks good',
            action: 'mark_looks_good',
            stop_id: 's3',
        })
    })
})
