import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import type { DraftComment } from './drafts-file'
import { mapHtml, type MapWalkState } from './map-html'
import { groupedLineCounts } from './testing/grouped-line-counts'
import { htmlText } from './testing/html-text'
import {
    attrOf,
    findElements,
    stripScriptsAndStyles,
    type FoundElement,
} from './testing/map-dom'

import type { Story } from '../../engine/src/story/story-schema'
import { groupedStory } from '../../engine/src/story/testing/grouped-story'

/**
 * The map's sticky action bar (#809, spec #807 section 3): the action
 * row, the progress strip, the legend and the where-to-look answer button,
 * all inside the one `data-action-bar` header.
 */

const ALL_IDS = Array.from({ length: 24 }, (_, at) => `s${at + 1}`)

const renderGrouped = ({
    story = groupedStory(),
    state,
    approved_files = [],
    drafts = [],
}: {
    story?: Story
    state?: Partial<MapWalkState>
    approved_files?: string[]
    drafts?: DraftComment[]
} = {}) =>
    mapHtml({
        story,
        line_counts: groupedLineCounts(),
        state: {
            current_stop_id: null,
            done_stop_ids: [],
            to_walk_stop_ids: story.stops.map(({ id }) => id),
            ...state,
        },
        approved_files,
        drafts,
        github_threads: [],
    })

const lineDraft = ({
    path,
    id = `d-${path}`,
}: {
    path: string
    id?: string
}): DraftComment => ({
    id,
    kind: 'line',
    path,
    side: 'head',
    start_line: 1,
    end_line: 1,
    body: 'Check this line.',
})

const pullRequestDraft = ({ id }: { id: string }): DraftComment => ({
    id,
    kind: 'pull_request',
    path: null,
    side: null,
    start_line: null,
    end_line: null,
    body: 'Overall fine.',
})

const attr = ({ el, name }: { el: FoundElement | undefined; name: string }) =>
    attrOf({ attrs: el?.attrs ?? '', name })

const actionBarsOf = ({ html }: { html: string }) =>
    findElements({
        html,
        where: (el) => /\bdata-action-bar\b/.test(el.attrs),
    })

const barOf = ({ html }: { html: string }): FoundElement | undefined =>
    actionBarsOf({ html })[0]

/** The bar's elements whose attribute `name` is `value`. */
const inBar = ({
    html,
    name,
    value,
}: {
    html: string
    name: string
    value?: string
}) =>
    findElements({
        html: barOf({ html })?.html ?? '',
        where: (el) => {
            const found = attrOf({ attrs: el.attrs, name })
            return value === undefined ? found !== null : found === value
        },
    })

/** The bar's text between the `‹` button and the `Next stop ›` button. */
const labelOf = ({ html }: { html: string }): string => {
    const bar_html = barOf({ html })?.html ?? ''
    const previous = inBar({ html, name: 'data-id', value: 'previous_stop' })[0]
    const next = inBar({ html, name: 'data-id', value: 'next_stop' })[0]
    if (previous === undefined || next === undefined) return ''
    return htmlText({
        html: bar_html.slice(previous.start + previous.html.length, next.start),
    })
}

/** The bar's `data-stop-action` buttons as `{ text, action, stop_id }`. */
const barStopActions = ({ html }: { html: string }) =>
    inBar({ html, name: 'data-stop-action' }).map((el) => ({
        text: htmlText({ html: el.html }),
        action: attr({ el, name: 'data-stop-action' }),
        stop_id: attr({ el, name: 'data-stop-id' }),
    }))

const segmentsOf = ({ html }: { html: string }) =>
    findElements({
        html,
        where: (el) =>
            attrOf({ attrs: el.attrs, name: 'data-strip-stop' }) !== null,
    })

const segmentOf = ({ html, stop_id }: { html: string; stop_id: string }) =>
    segmentsOf({ html }).find(
        (el) => attr({ el, name: 'data-strip-stop' }) === stop_id
    )

const stripStates = ({ html }: { html: string }) =>
    Object.fromEntries(
        segmentsOf({ html }).map((el) => [
            attr({ el, name: 'data-strip-stop' }),
            attr({ el, name: 'data-strip-state' }),
        ])
    )

const legendsOf = ({ html }: { html: string }) =>
    findElements({
        html,
        where: (el) => /\bdata-legend\b/.test(el.attrs),
    })

/** The state of the strip-states criterion (AC7). */
const STRIP_STATE = {
    state: { current_stop_id: 's3', done_stop_ids: ['s1', 's2'] },
    approved_files: ['src/g1/s1.ts'],
    drafts: [lineDraft({ path: 'src/g1/s2.ts' })],
}

describe('the map action bar (#809)', () => {
    test('with s3 current, the one data-action-bar holds Prev, Stop 3 of 24, Next stop ›, This stop looks good on s3, Comment on PR and Send the review, in order', () => {
        const html = renderGrouped({ state: { current_stop_id: 's3' } })
        const [previous] = inBar({
            html,
            name: 'data-id',
            value: 'previous_stop',
        })
        const [next] = inBar({ html, name: 'data-id', value: 'next_stop' })
        const [mark] = inBar({
            html,
            name: 'data-stop-action',
            value: 'mark_looks_good',
        })
        const [comment] = inBar({
            html,
            name: 'data-id',
            value: 'comment_on_pull_request',
        })
        const [send] = inBar({ html, name: 'data-id', value: 'send_review' })
        const buttons = [previous, next, mark, comment, send]

        expect(actionBarsOf({ html })).toHaveLength(1)
        expect(buttons.map((el) => el?.tag.toLowerCase())).toEqual([
            'button',
            'button',
            'button',
            'button',
            'button',
        ])
        expect(attr({ el: previous, name: 'title' })).toBe('Previous stop')
        expect(labelOf({ html })).toBe('Stop 3 of 24')
        expect(htmlText({ html: next?.html ?? '' })).toBe('Next stop ›')
        expect(htmlText({ html: mark?.html ?? '' })).toBe(
            'This stop looks good'
        )
        expect(attr({ el: mark, name: 'data-stop-id' })).toBe('s3')
        expect(htmlText({ html: comment?.html ?? '' })).toBe('Comment on PR')
        expect(htmlText({ html: send?.html ?? '' })).toStartWith(
            'Send the review'
        )
        const starts = buttons.map((el) => el?.start ?? -1)
        expect(starts.every((start) => start >= 0)).toBe(true)
        expect(starts).toEqual(starts.toSorted((a, b) => a - b))
    })

    test('before the walk the label reads Walk: 24 stops with no data-stop-action button, and with every stop done it reads All 24 stops walked', () => {
        const before = renderGrouped()
        const all_done = renderGrouped({
            state: { current_stop_id: 's24', done_stop_ids: ALL_IDS },
        })

        expect(labelOf({ html: before })).toBe('Walk: 24 stops')
        expect(inBar({ html: before, name: 'data-stop-action' })).toEqual([])
        expect(labelOf({ html: all_done })).toBe('All 24 stops walked')
    })

    test('with s3, s9 and s24 to walk, all done and s24 current, the label reads All 3 stops walked', () => {
        const to_walk = ['s3', 's9', 's24']
        const html = renderGrouped({
            state: {
                current_stop_id: 's24',
                done_stop_ids: to_walk,
                to_walk_stop_ids: to_walk,
            },
        })

        expect(labelOf({ html })).toBe('All 3 stops walked')
    })

    test('with s3 current and looking good, the bar has ✓ Looks good and Undo, both undo_looks_good on s3', () => {
        const html = renderGrouped({
            state: { current_stop_id: 's3' },
            approved_files: ['src/g1/s3.ts'],
        })

        expect(barStopActions({ html })).toEqual([
            { text: '✓ Looks good', action: 'undo_looks_good', stop_id: 's3' },
            { text: 'Undo', action: 'undo_looks_good', stop_id: 's3' },
        ])
    })

    test('the send_review button holds a data-drafts-pill reading 3 drafts with three drafts, 1 draft with one, and none with no drafts', () => {
        const pillOf = ({ drafts }: { drafts: DraftComment[] }) => {
            const html = renderGrouped({
                state: { current_stop_id: 's3' },
                drafts,
            })
            const [send] = inBar({
                html,
                name: 'data-id',
                value: 'send_review',
            })
            return findElements({
                html: send?.html ?? '',
                where: (el) => /\bdata-drafts-pill\b/.test(el.attrs),
            }).map((el) => htmlText({ html: el.html }))
        }

        expect(
            pillOf({
                drafts: [
                    lineDraft({ path: 'src/g1/s2.ts', id: 'd1' }),
                    lineDraft({ path: 'src/g1/s4.ts', id: 'd2' }),
                    pullRequestDraft({ id: 'd3' }),
                ],
            })
        ).toEqual(['3 drafts'])
        expect(pillOf({ drafts: [pullRequestDraft({ id: 'd1' })] })).toEqual([
            '1 draft',
        ])
        expect(pillOf({ drafts: [] })).toEqual([])
    })

    test('the map has exactly one header element, with class map-header and data-action-bar', () => {
        const html = renderGrouped({ state: { current_stop_id: 's3' } })
        const headers = findElements({
            html,
            where: (el) => el.tag.toLowerCase() === 'header',
        })

        expect(headers).toHaveLength(1)
        expect(attr({ el: headers[0], name: 'class' })).toBe('map-header')
        expect(/\bdata-action-bar\b/.test(headers[0]?.attrs ?? '')).toBe(true)
    })

    test('with s3 current, exactly 5 elements carry data-id, all inside the action bar, in the order previous_stop, next_stop, comment_on_pull_request, send_review, comment_on_pull_request', () => {
        const html = renderGrouped({ state: { current_stop_id: 's3' } })
        const bar = barOf({ html })
        const bar_start = bar?.start ?? -1
        const bar_end = bar_start + (bar?.html.length ?? 0)
        const with_id = findElements({
            html: stripScriptsAndStyles({ html }),
            where: (el) =>
                attrOf({ attrs: el.attrs, name: 'data-id' }) !== null,
        })

        expect(with_id.map((el) => attr({ el, name: 'data-id' }))).toEqual([
            'previous_stop',
            'next_stop',
            'comment_on_pull_request',
            'send_review',
            'comment_on_pull_request',
        ])
        expect(
            with_id.every((el) => el.start > bar_start && el.start < bar_end)
        ).toBe(true)
    })
})

describe('the map progress strip (#809)', () => {
    test('the map has 24 data-strip-stop buttons, s1 to s24 in order, each with the same data-select-stop and no text', () => {
        const html = renderGrouped({ state: { current_stop_id: 's3' } })
        const segments = segmentsOf({ html })

        expect(
            segments.map((el) => attr({ el, name: 'data-strip-stop' }))
        ).toEqual(ALL_IDS)
        expect(
            segments.map((el) => attr({ el, name: 'data-select-stop' }))
        ).toEqual(ALL_IDS)
        expect(segments.map((el) => htmlText({ html: el.html }))).toEqual(
            ALL_IDS.map(() => '')
        )
        expect(segments.map((el) => el.tag.toLowerCase())).toEqual(
            ALL_IDS.map(() => 'button')
        )
        expect(
            segments.filter(
                (el) =>
                    attr({ el, name: 'data-stop-id' }) !== null ||
                    attr({ el, name: 'data-state' }) !== null
            )
        ).toEqual([])
    })

    test('with s1 looking good, s1 and s2 done, a draft on s2 and s3 current, the strip states are looks_good, has_drafts, current, then not_started', () => {
        const html = renderGrouped(STRIP_STATE)

        expect(stripStates({ html })).toEqual(
            Object.fromEntries(
                ALL_IDS.map((id) => [
                    id,
                    id === 's1'
                        ? 'looks_good'
                        : id === 's2'
                          ? 'has_drafts'
                          : id === 's3'
                            ? 'current'
                            : 'not_started',
                ])
            )
        )
    })

    test('only the s3 segment has data-here="true", and it keeps it when s3 looks good while its data-strip-state becomes looks_good', () => {
        const hereOf = ({ html }: { html: string }) =>
            segmentsOf({ html })
                .filter((el) => attr({ el, name: 'data-here' }) === 'true')
                .map((el) => attr({ el, name: 'data-strip-stop' }))
        const plain = renderGrouped({ state: { current_stop_id: 's3' } })
        const good = renderGrouped({
            state: { current_stop_id: 's3' },
            approved_files: ['src/g1/s3.ts'],
        })

        expect(hereOf({ html: plain })).toEqual(['s3'])
        expect(hereOf({ html: good })).toEqual(['s3'])
        expect(
            attr({
                el: segmentOf({ html: good, stop_id: 's3' }),
                name: 'data-strip-state',
            })
        ).toBe('looks_good')
    })

    test('with every stop done and s24 current, only the s24 segment has data-here="true", and its data-strip-state is walked', () => {
        const html = renderGrouped({
            state: { current_stop_id: 's24', done_stop_ids: ALL_IDS },
        })
        const here = segmentsOf({ html })
            .filter((el) => attr({ el, name: 'data-here' }) === 'true')
            .map((el) => attr({ el, name: 'data-strip-stop' }))

        expect(labelOf({ html })).toBe('All 24 stops walked')
        expect(here).toEqual(['s24'])
        expect(
            attr({
                el: segmentOf({ html, stop_id: 's24' }),
                name: 'data-strip-state',
            })
        ).toBe('walked')
    })

    test('a stop missing from to_walk_stop_ids and not done has data-strip-state="unchanged"', () => {
        const html = renderGrouped({
            state: {
                current_stop_id: 's3',
                to_walk_stop_ids: ALL_IDS.filter((id) => id !== 's5'),
            },
        })

        expect(
            attr({
                el: segmentOf({ html, stop_id: 's5' }),
                name: 'data-strip-state',
            })
        ).toBe('unchanged')
    })

    test('in the strip-states state, the s2, s3 and s4 segments have the title and aria-label Has drafts, You are here and Not started', () => {
        const html = renderGrouped(STRIP_STATE)
        const labelsOf = ({ stop_id }: { stop_id: string }) => {
            const el = segmentOf({ html, stop_id })
            return [
                attr({ el, name: 'title' }),
                attr({ el, name: 'aria-label' }),
            ]
        }

        expect(labelsOf({ stop_id: 's2' })).toEqual([
            'Stop 2: Step 2 · Has drafts',
            'Stop 2: Step 2 · Has drafts',
        ])
        expect(labelsOf({ stop_id: 's3' })).toEqual([
            'Stop 3: Step 3 · You are here',
            'Stop 3: Step 3 · You are here',
        ])
        expect(labelsOf({ stop_id: 's4' })).toEqual([
            'Stop 4: Step 4 · Not started',
            'Stop 4: Step 4 · Not started',
        ])
    })
})

describe('the map legend (#809)', () => {
    test('the legend reads 1 looks good · 1 with drafts in the strip-states state, 2 walked with s1 and s2 done, and is absent before the walk', () => {
        const legendText = ({ html }: { html: string }) =>
            legendsOf({ html }).map((el) => htmlText({ html: el.html }))

        expect(legendText({ html: renderGrouped(STRIP_STATE) })).toEqual([
            '1 looks good · 1 with drafts',
        ])
        expect(
            legendText({
                html: renderGrouped({
                    state: {
                        current_stop_id: 's3',
                        done_stop_ids: ['s1', 's2'],
                    },
                }),
            })
        ).toEqual(['2 walked'])
        expect(legendsOf({ html: renderGrouped() })).toEqual([])
    })

    test('with s3 current, looking good and holding a line draft, the legend reads 1 looks good · 1 with drafts', () => {
        const html = renderGrouped({
            state: { current_stop_id: 's3' },
            approved_files: ['src/g1/s3.ts'],
            drafts: [lineDraft({ path: 'src/g1/s3.ts' })],
        })

        expect(
            legendsOf({ html }).map((el) => htmlText({ html: el.html }))
        ).toEqual(['1 looks good · 1 with drafts'])
    })
})

describe('the feature map page for the action bar (#809)', () => {
    test('the walk page map section lists map-action-bar.test.ts and action-bar-messages.test.ts and names the data-action-bar header the map renders', async () => {
        const page = await readFile(
            join(import.meta.dir, '../../../docs/feature-map/walk.md'),
            'utf8'
        )
        const map_section = page
            .split('\n## ')
            .find((part) => part.startsWith('The map\n'))

        expect(map_section).toContain(
            '- `packages/walk/src/map-action-bar.test.ts`'
        )
        expect(map_section).toContain(
            '- `packages/walk/src/action-bar-messages.test.ts`'
        )
        expect(map_section).toContain('`data-action-bar`')
        expect(
            actionBarsOf({
                html: renderGrouped({ state: { current_stop_id: 's3' } }),
            })
        ).toHaveLength(1)
    })
})

describe('the where-to-look answer button (#809)', () => {
    test('with an author question the badge reads Author asks and an Answer on the PR › button follows the question; a guessed one reads Guessed with no such button', () => {
        const author_story = groupedStory()
        author_story.summary.feedback_wanted = {
            ...author_story.summary.feedback_wanted,
            source: 'author',
        }
        const guessed_story = groupedStory()
        guessed_story.summary.feedback_wanted = {
            ...guessed_story.summary.feedback_wanted,
            source: 'guessed',
        }
        const whereOf = ({ html }: { html: string }) =>
            findElements({
                html,
                where: (el) =>
                    /\bwhere-to-look\b/.test(
                        attrOf({ attrs: el.attrs, name: 'class' }) ?? ''
                    ),
            })[0]
        const answersOf = ({ html }: { html: string }) =>
            findElements({
                html,
                where: (el) => el.tag.toLowerCase() === 'button',
            }).filter(
                (el) => htmlText({ html: el.html }) === 'Answer on the PR ›'
            )

        const author_html = renderGrouped({ story: author_story })
        const author_where = whereOf({ html: author_html })?.html ?? ''
        const [answer] = answersOf({ html: author_where })
        const question_at = author_where.indexOf(
            author_story.summary.feedback_wanted.text
        )
        expect(htmlText({ html: author_where })).toContain('Author asks')
        expect(attr({ el: answer, name: 'data-id' })).toBe(
            'comment_on_pull_request'
        )
        expect(question_at).toBeGreaterThanOrEqual(0)
        expect(answer?.start ?? -1).toBeGreaterThan(question_at)

        const guessed_html = renderGrouped({ story: guessed_story })
        const guessed_where = whereOf({ html: guessed_html })?.html ?? ''
        expect(htmlText({ html: guessed_where })).toContain('Guessed')
        expect(answersOf({ html: guessed_html })).toEqual([])
    })
})
