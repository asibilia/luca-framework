import type { DraftComment } from './drafts-file'
import {
    countText,
    formatNumber,
    progressText,
    stopStatusOf,
    type MapModel,
    type MapWalkState,
} from './map-model'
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

/** A strip segment's state, in the spec's order (#807, section 3). */
const stripStateOf = ({
    model,
    stop_id,
}: {
    model: MapModel
    stop_id: string
}): StripState => {
    const { looks_good, draft_count } = stopStatusOf({ model, stop_id })
    const state = model.stop_states.get(stop_id) ?? 'left'
    if (looks_good) return 'looks_good'
    if (state === 'current') return 'current'
    if (draft_count > 0) return 'has_drafts'
    if (state === 'done') return 'walked'
    if (state === 'unchanged') return 'unchanged'
    return 'not_started'
}

const toggleHtml = ({
    story,
    model,
    state,
}: {
    story: Story
    model: MapModel
    state: MapWalkState
}): string => {
    const stop = story.stops.find(({ id }) => id === state.current_stop_id)
    if (stop === undefined) return ''
    const sid = escapeHtml({ text: stop.id })
    return stopStatusOf({ model, stop_id: stop.id }).looks_good
        ? [
              `<button type="button" class="looks-good-on" data-stop-action="undo_looks_good" data-stop-id="${sid}">✓ Looks good</button>`,
              `<button type="button" data-stop-action="undo_looks_good" data-stop-id="${sid}">Undo</button>`,
          ].join('\n')
        : `<button type="button" class="bar-primary" data-stop-action="mark_looks_good" data-stop-id="${sid}">This stop looks good</button>`
}

const legendHtml = ({
    story,
    model,
}: {
    story: Story
    model: MapModel
}): string => {
    const statuses = story.stops.map((stop) =>
        stopStatusOf({ model, stop_id: stop.id })
    )
    const good = statuses.filter((status) => status.looks_good).length
    const with_drafts = statuses.filter(
        (status) => status.draft_count > 0
    ).length
    const walked = statuses.filter((status) => status.walked).length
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
    drafts,
}: {
    story: Story
    model: MapModel
    state: MapWalkState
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
    const segments = story.stops.map((stop, index) => {
        const strip_state = stripStateOf({ model, stop_id: stop.id })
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
        toggleHtml({ story, model, state }),
        '<button type="button" data-id="comment_on_pull_request">Comment on PR</button>',
        `<button type="button" class="bar-send" data-id="send_review">Send the review${pill}</button>`,
        '</div>',
        `<div class="progress-strip">${segments.join('')}</div>`,
        legendHtml({ story, model }),
    ]
        .filter((part) => part !== '')
        .join('\n')
}
