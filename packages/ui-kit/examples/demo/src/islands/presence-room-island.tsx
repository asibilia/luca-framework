import type { Peer, RoomRef } from '@alecsibilia/ui-kit/live'
import { Badge, Stack } from '@alecsibilia/ui-kit/ui'
import { createModel, For } from '@alecsibilia/ui-kit/view'

import {
    initPresence,
    otherPeers,
    peerLabel,
    presenceLabel,
    presenceSubscriptions,
    presenceTone,
    updatePresence,
} from '../models/presence.model.ts'

/** JSON props: which room, and the test id of its count badge. */
export interface RoomPresenceProps {
    readonly room: RoomRef
    readonly testId: string
}

/**
 * Island (hydrated at load): who is in a live room, as Messages from the
 * kit's `presence(...)` subscription. The server renders "Connecting..."
 * (with JS off it stays that way); the socket opens once the island's
 * hydration has settled. Hydrated rather than a lazy (client-only) wake:
 * measured cheaper (a few nodes on the page's one hydration pass vs a cold
 * client render later; `packages/ui-kit/docs/ui-kit-live-rooms.md`, "Client").
 */
export default function RoomPresenceIsland(props: RoomPresenceProps) {
    const [model] = createModel({
        init: () => initPresence(props.room),
        update: updatePresence,
        subscriptions: presenceSubscriptions,
    })
    return (
        <Stack direction="row" gap="xs" align="center">
            <Badge tone={presenceTone(model())} testId={props.testId}>
                {presenceLabel(model())}
            </Badge>
            <For each={otherPeers(model())} keyed={(peer: Peer) => peer.id}>
                {(peer) => <Badge tone="violet">{peerLabel(peer())}</Badge>}
            </For>
        </Stack>
    )
}
