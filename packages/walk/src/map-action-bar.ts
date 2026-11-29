import type { DraftComment } from './drafts-file'
import {
    countText,
    formatNumber,
    progressText,
    stopFilesOf,
    type MapModel,
    type MapWalkState,
} from './map-model'
import { stopLooksGood } from './stop-actions'
import { escapeHtml } from './webview-html'

import type { Story } from '../../engine/src/story/story-schema'

/**
 * The Map panel's sticky action bar (#809, spec #807 section 3): the
 * action row, the progress strip and its legend.
 */

/** The action bar's `data-id` buttons, by the command each one runs. */
export const ACTION_BAR_COMMANDS: Record<string, string> = {
    previous_stop: 'lucaWalk.previousStop',
    next_stop: 'lucaWalk.nextStop',
    comment_on_pull_request: 'lucaWalk.commentOnPullRequest',
    send_review: 'lucaWalk.sendReview',
}

type StripState =
    | 'looks_good'
    | 'current'
    | 'has_drafts'
    | 'walked'
    | 'unchanged'
    | 'not_started'

const STRIP_LABELS: Record<StripState, string> = {
    looks_good: 'Looks good',
    current: 'You are here',
    has_drafts: 'Has drafts',
    walked: 'Walked',
    unchanged: 'Nothing new',
    not_started: 'Not started',
}

type StopFlags = {
    looks_good: boolean
    has_drafts: boolean
    done: boolean
    strip_state: StripState
}

/** Each stop's looks-good, drafts and strip state, in `story.stops` order. */
const flagsOf = ({
    story,
    model,
    approved_files,
    drafts,
}: {
    story: Story
    model: MapModel
    approved_files: string[]
    drafts: DraftComment[]
}): StopFlags[] =>
    story.stops.map((stop) => {
        const looks_good = stopLooksGood({
            paths: stopFilesOf({ stop }),
            approved_files,
        })
        const has_drafts = drafts.some(
            (draft) =>
                draft.path !== null &&
                model.first_stop_by_path.get(draft.path) === stop.id
        )
        const state = model.stop_states.get(stop.id) ?? 'left'
        let strip_state: StripState = 'not_started'
        if (looks_good) strip_state = 'looks_good'
        else if (state === 'current') strip_state = 'current'
        else if (has_drafts) strip_state = 'has_drafts'
        else if (state === 'done') strip_state = 'walked'
        else if (state === 'unchanged') strip_state = 'unchanged'
        return { looks_good, has_drafts, done: state === 'done', strip_state }
    })

const toggleHtml = ({
    story,
    state,
    approved_files,
}: {
    story: Story
    state: MapWalkState
    approved_files: string[]
}): string => {
    const stop = story.stops.find(({ id }) => id === state.current_stop_id)
    if (stop === undefined) return ''
    const sid = escapeHtml({ text: stop.id })
    return stopLooksGood({ paths: stopFilesOf({ stop }), approved_files })
        ? [
              `<button type="button" class="looks-good-on" data-stop-action="undo_looks_good" data-stop-id="${sid}">✓ Looks good</button>`,
              `<button type="button" data-stop-action="undo_looks_good" data-stop-id="${sid}">Undo</button>`,
          ].join('\n')
        : `<button type="button" class="bar-primary" data-stop-action="mark_looks_good" data-stop-id="${sid}">This stop looks good</button>`
}

const legendHtml = ({ flags }: { flags: StopFlags[] }): string => {
    const good = flags.filter((flag) => flag.looks_good).length
    const with_drafts = flags.filter((flag) => flag.has_drafts).length
    const walked = flags.filter(
        (flag) => flag.done && !flag.looks_good && !flag.has_drafts
    ).length
    const parts = [
        good === 0
            ? ''
            : countText({ count: good, one: 'looks good', many: 'look good' }),
        with_drafts === 0
            ? ''
            : `${formatNumber({ value: with_drafts })} with drafts`,
        walked === 0 ? '' : `${formatNumber({ value: walked })} walked`,
    ].filter((part) => part !== '')
    if (parts.length === 0) return ''
    return `<div class="strip-legend" data-legend>${escapeHtml({ text: parts.join(' · ') })}</div>`
}

/** Renders the action row, the progress strip and the legend. */
export const mapActionBarHtml = ({
    story,
    model,
    state,
    approved_files,
    drafts,
}: {
    story: Story
    model: MapModel
    state: MapWalkState
    approved_files: string[]
    drafts: DraftComment[]
}): string => {
    const label = progressText({
        state,
        stop_ids: story.stops.map(({ id }) => id),
    })
    const pill =
        drafts.length === 0
            ? ''
            : ` <span class="drafts-pill" data-drafts-pill>${countText({ count: drafts.length, one: 'draft', many: 'drafts' })}</span>`
    const flags = flagsOf({ story, model, approved_files, drafts })
    const segments = story.stops.map((stop, index) => {
        const strip_state = flags[index]?.strip_state ?? 'not_started'
        const title = escapeHtml({
            text: `Stop ${formatNumber({ value: index + 1 })}: ${stop.title} · ${STRIP_LABELS[strip_state]}`,
        })
        const sid = escapeHtml({ text: stop.id })
        const here =
            state.current_stop_id === stop.id ? ' data-here="true"' : ''
        return `<button type="button" class="strip-seg" data-strip-stop="${sid}" data-select-stop="${sid}" data-strip-state="${strip_state}"${here} title="${title}" aria-label="${title}"></button>`
    })
    return [
        '<div class="action-row">',
        '<button type="button" title="Previous stop" data-id="previous_stop">‹</button>',
        `<span class="bar-label">${escapeHtml({ text: label })}</span>`,
        '<button type="button" data-id="next_stop">Next stop ›</button>',
        toggleHtml({ story, state, approved_files }),
        '<button type="button" data-id="comment_on_pull_request">Comment on PR</button>',
        `<button type="button" class="bar-send" data-id="send_review">Send the review${pill}</button>`,
        '</div>',
        `<div class="progress-strip">${segments.join('')}</div>`,
        legendHtml({ flags }),
    ]
        .filter((part) => part !== '')
        .join('\n')
}
