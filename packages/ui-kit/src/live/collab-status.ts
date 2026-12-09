/**
 * What the kit's collab part (`<CollabText>`, `@alecsibilia/ui-kit/elements/editor`) tells the
 * model that hosts it: only the editor's status, never the document. Pure
 * types (a `.model.ts` imports them through `@alecsibilia/ui-kit/logic`).
 */

/**
 * - `Connecting`: the doc socket is opening, or has not synced yet.
 * - `Synced`: in sync with the room, and the viewer may edit.
 * - `ReadOnly`: in sync, but the room says the viewer may only read
 *   (`authorize(user, room, "edit")` was false, or the room refused a write).
 * - `Offline`: the socket dropped after a sync (or the tab has been hidden
 *   for 30 s); edits made meanwhile stay in the tab and merge on reconnect.
 */
export type CollabStatus = 'Connecting' | 'Synced' | 'ReadOnly' | 'Offline'

/** The one Message the collab part sends to its host model (through the island's `send`). */
export interface CollabStatusChanged {
    readonly _tag: 'CollabStatusChanged'
    readonly status: CollabStatus
}

/**
 * The status the host model sees, from the doc socket's state, whether the
 * room's `welcome` has said who we are, the room's access, and whether the
 * room refused a write. Kit-internal (exported for tests).
 */
export function collabStatusOf({
    connection,
    welcomed,
    access,
    refused,
}: {
    readonly connection: 'Connecting' | 'Synced' | 'Offline'
    readonly welcomed: boolean
    readonly access: 'Editor' | 'Reader'
    readonly refused: boolean
}): CollabStatus {
    if (connection !== 'Synced') return connection
    if (!welcomed) return 'Connecting'
    return access === 'Editor' && !refused ? 'Synced' : 'ReadOnly'
}
