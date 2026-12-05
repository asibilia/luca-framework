import type { RoomRef } from '../../live/index.ts'

/** A fixture presence island: any declared room. */
export interface PresenceIslandProps {
    readonly room: RoomRef
    readonly testId: string
}

export default function PresenceIsland(props: PresenceIslandProps) {
    return <p data-testid={props.testId}>{props.room.key}</p>
}
