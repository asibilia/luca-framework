import type { Peer, RoomRef } from '@alecsibilia/ui-kit/live'
import {
    matchTag,
    presence,
    type RoomPresence,
    type Subscription,
} from '@alecsibilia/ui-kit/logic'

/**
 * "N people here" for one live room (the page's room on every page, the
 * plan's room on a plan page). Server data arriving as Messages: the kit's
 * `presence({ room, toMessage })` subscription, over the page's one shared
 * socket for that room. Cursor frames on the same socket never reach
 * `update` (the kit draws them in `<LiveCursors>`).
 *
 * The room is island props (JSON), captured once at init: a page shows one
 * room per presence island, and navigation is a full page load.
 */
export interface PresenceModel {
    readonly room: RoomRef
    readonly presence: RoomPresence
}

export type PresenceMsg = {
    readonly _tag: 'PresenceChanged'
    readonly presence: RoomPresence
}

export function initPresence(room: RoomRef): PresenceModel {
    return { room, presence: { _tag: 'Connecting' } }
}

export function updatePresence(
    model: PresenceModel,
    msg: PresenceMsg
): PresenceModel {
    return matchTag(msg, {
        PresenceChanged: ({ presence: next }) => ({ ...model, presence: next }),
    })
}

export function presenceSubscriptions(
    model: PresenceModel
): readonly Subscription<PresenceMsg>[] {
    return [
        presence({
            room: model.room,
            toMessage: (next): PresenceMsg => ({
                _tag: 'PresenceChanged',
                presence: next,
            }),
        }),
    ]
}

// Selectors ------------------------------------------------------------------

/**
 * "Just you here" / "3 people here" / "Connecting..." / "Offline". People
 * are presence peers: a signed-in user's tabs count once, each anonymous
 * tab counts (no cookie for guests, by design).
 */
export function presenceLabel(model: PresenceModel): string {
    return matchTag(model.presence, {
        Connecting: () => 'Connecting...',
        Offline: () => 'Offline · reconnecting',
        Here: ({ peers }) =>
            peers.length <= 1 ? 'Just you here' : `${peers.length} people here`,
    })
}

export function presenceTone(
    model: PresenceModel
): 'success' | 'info' | 'neutral' | 'warning' {
    return matchTag(model.presence, {
        Connecting: () => 'neutral' as const,
        Offline: () => 'warning' as const,
        Here: ({ peers }) =>
            peers.length > 1 ? ('success' as const) : ('info' as const),
    })
}

/** Everyone else in the room (name chips), in the room's order. */
export function otherPeers(model: PresenceModel): readonly Peer[] {
    return matchTag(model.presence, {
        Connecting: () => [],
        Offline: () => [],
        Here: ({ peers, self }) => peers.filter((peer) => peer.id !== self),
    })
}

/** The chip text for a peer ("Guest" peers are anonymous tabs). */
export function peerLabel(peer: Peer): string {
    return peer.name
}
