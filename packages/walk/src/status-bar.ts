import { countText, progressText } from './map-model'
import { stopLooksGood } from './stop-actions'
import type { WalkHost, WalkStatusAction } from './walk-host'
import type { WalkState } from './walk-place'
import type { WalkSession } from './walk-session'

/**
 * Status bar quick actions (#776, section 5): live progress and one-click
 * actions while a walk or plain-diff browse session is active, hidden when
 * no session is active.
 */

/** The looks-good item: it flips when the current stop looks good. */
const looksGoodAction = ({
    looks_good,
}: {
    looks_good: boolean
}): WalkStatusAction =>
    looks_good
        ? {
              id: 'looks_good',
              text: '$(pass-filled) Looks good',
              tooltip: 'Every file in this stop looks good. Click to undo.',
              command: 'lucaWalk.markStopLooksGood',
          }
        : {
              id: 'looks_good',
              text: '$(check) This stop looks good',
              tooltip: 'Mark every file in the current stop as looking good',
              command: 'lucaWalk.markStopLooksGood',
          }

/**
 * Builds the 5 status bar quick actions for an active walk or browse
 * session. `looks_good` says whether the current stop looks good, and
 * `drafts_count` how many drafts are waiting to be sent.
 */
export const statusBarActions = ({
    state,
    has_story,
    looks_good = false,
    drafts_count = 0,
}: {
    state: WalkState
    has_story: boolean
    looks_good?: boolean
    drafts_count?: number
}): WalkStatusAction[] => [
    {
        id: 'progress',
        text: progressText({ state, stop_ids: state.stop_ids }),
        tooltip: has_story ? 'Show the map' : 'Back to the walk',
        command: has_story ? 'lucaWalk.showMap' : 'lucaWalk.backToWalk',
    },
    {
        id: 'previous_stop',
        text: '$(arrow-left) Prev',
        tooltip: 'Go to the previous stop',
        command: 'lucaWalk.previousStop',
    },
    {
        id: 'next_stop',
        text: '$(arrow-right) Next stop',
        tooltip: 'Go to the next stop',
        command: 'lucaWalk.nextStop',
    },
    looksGoodAction({
        looks_good: looks_good && state.current_stop_id !== null,
    }),
    {
        id: 'send_review',
        text:
            drafts_count > 0
                ? `$(comment-discussion) Send the review · ${countText({ count: drafts_count, one: 'draft', many: 'drafts' })}`
                : '$(comment-discussion) Send the review',
        tooltip: 'Send your review to GitHub',
        command: 'lucaWalk.sendReview',
    },
]

/** Whether the current stop of `walk` looks good; false with no current stop. */
const currentLooksGood = ({
    walk,
    approved_files,
}: {
    walk: WalkSession
    approved_files: string[]
}): boolean => {
    const stop_id = walk.state().current_stop_id
    if (stop_id === null) return false
    return stopLooksGood({
        paths: walk.filesOf({ stop_id }) ?? [],
        approved_files,
    })
}

/**
 * Updates the host's status bar quick actions for `walk` (hides them when
 * null). `approved_files` are the files marked as looking good, and
 * `drafts_count` the unsent drafts.
 */
export const showStatusBar = async ({
    host,
    walk,
    approved_files = [],
    drafts_count = 0,
}: {
    host: WalkHost
    walk: WalkSession | null
    approved_files?: string[]
    drafts_count?: number
}): Promise<void> => {
    const items =
        walk === null
            ? []
            : statusBarActions({
                  state: walk.state(),
                  has_story: walk.story !== null,
                  looks_good: currentLooksGood({ walk, approved_files }),
                  drafts_count,
              })
    await host.showStatusActions({ items })
}
