import { z } from 'zod'

import type { Shown } from './load-pull-request'
import type { WalkHost } from './walk-host'

/**
 * Stop-level actions (#776, section 3): `This stop looks good` and the
 * `stop_action` messages sent from the Map panel.
 */

const StopArgSchema = z.object({ stop_id: z.string() })

export const StopActionMessageSchema = z.object({
    type: z.literal('stop_action'),
    action: z.enum(['open', 'mark_looks_good', 'undo_looks_good', 'walk_next']),
    stop_id: z.string(),
})
export type StopActionMessage = z.infer<typeof StopActionMessageSchema>

/**
 * Whether a stop looks good: it has at least one file and every one of
 * its `paths` is in `approved_files` (#807, section 1).
 */
export const stopLooksGood = ({
    paths,
    approved_files,
}: {
    paths: string[]
    approved_files: string[]
}): boolean =>
    paths.length > 0 && paths.every((path) => approved_files.includes(path))

/**
 * Toggles "looks good" on a stop: the stop named in `args[0]`
 * (`{ stop_id }`), or the current stop when no argument is given. A stop
 * that looks good has every file's mark cleared; otherwise every file is
 * marked. No message either way.
 */
export const markStopLooksGood = async ({
    host,
    now,
    args,
}: {
    host: WalkHost
    now: Shown
    args: unknown[]
}): Promise<void> => {
    if (now.walk === null) {
        await host.showMessage({ kind: 'info', text: 'Start the walk first.' })
        return
    }
    const parsed = StopArgSchema.safeParse(args[0])
    const stop_id = parsed.success
        ? parsed.data.stop_id
        : now.walk.state().current_stop_id
    if (stop_id === null) {
        await host.showMessage({ kind: 'info', text: 'Start the walk first.' })
        return
    }
    const paths = now.walk.filesOf({ stop_id })
    if (paths === null) return
    if (
        stopLooksGood({ paths, approved_files: now.feedback.approvedFiles() })
    ) {
        await now.feedback.clearLooksGood({ paths })
        return
    }
    await now.feedback.markLooksGood({ paths })
}

/**
 * Handles a `stop_action` message from the Map panel. `mark_looks_good`
 * and `undo_looks_good` mark or clear the stop's files silently.
 */
export const handleStopAction = async ({
    now,
    action,
    stop_id,
}: {
    now: Shown
    action: StopActionMessage['action']
    stop_id: string
}): Promise<void> => {
    if (now.walk === null) return
    const paths = now.walk.filesOf({ stop_id })
    if (paths === null) return
    if (action === 'open') {
        await now.walk.pickStop({ stop_id })
        return
    }
    if (action === 'mark_looks_good') {
        await now.feedback.markLooksGood({ paths })
        return
    }
    if (action === 'undo_looks_good') {
        await now.feedback.clearLooksGood({ paths })
        return
    }
    await now.walk.pickStop({ stop_id })
    await now.walk.nextStop()
}
