import { isAllWalked, plural } from './map-model'
import { stopLooksGood } from './stop-actions'
import type { WalkHost, WalkStatusAction } from './walk-host'
import type { WalkState } from './walk-place'
import type { WalkSession } from './walk-session'

/**
 * Status bar quick actions (#776, section 5): live progress and one-click
 * actions while a walk or plain-diff browse session is active, hidden when
 * no session is active.
 */

const stopsText = ({ count }: { count: number }): string =>
    `${count} ${plural({ count, one: 'stop', many: 'stops' })}`

/**
 * The progress item's text. `All M stops walked` counts the stops to
 * walk, as the Map header does; `Stop N of M` and `Walk: M stops` count
 * every stop.
 */
const progressText = ({ state }: { state: WalkState }): string => {
    const total = state.stop_ids.length
    if (state.to_walk_stop_ids.length === 0) return 'Nothing new to walk'
    if (isAllWalked({ state })) {
        return `All ${stopsText({ count: state.to_walk_stop_ids.length })} walked`
    }
    const at =
        state.current_stop_id === null
            ? -1
            : state.stop_ids.indexOf(state.current_stop_id)
    if (at !== -1) return `Stop ${at + 1} of ${total}`
    return `Walk: ${stopsText({ count: total })}`
}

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
 * Builds the 4 status bar quick actions for an active walk or browse
 * session. `looks_good` says whether the current stop looks good.
 */
export const statusBarActions = ({
    state,
    has_story,
    looks_good = false,
}: {
    state: WalkState
    has_story: boolean
    looks_good?: boolean
}): WalkStatusAction[] => [
    {
        id: 'progress',
        text: progressText({ state }),
        tooltip: has_story ? 'Show the map' : 'Back to the walk',
        command: has_story ? 'lucaWalk.showMap' : 'lucaWalk.backToWalk',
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
        text: '$(comment-discussion) Send the review',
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
 * null). `approved_files` are the files marked as looking good.
 */
export const showStatusBar = async ({
    host,
    walk,
    approved_files = [],
}: {
    host: WalkHost
    walk: WalkSession | null
    approved_files?: string[]
}): Promise<void> => {
    const items =
        walk === null
            ? []
            : statusBarActions({
                  state: walk.state(),
                  has_story: walk.story !== null,
                  looks_good: currentLooksGood({ walk, approved_files }),
              })
    await host.showStatusActions({ items })
}
