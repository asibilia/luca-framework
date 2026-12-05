import { FIXTURE_ISLANDS as islands } from './fixtures/islands.ts'
import { boardNotesDoc, boardRoom, pageRoom } from './fixtures/live-rooms.ts'

/**
 * Type-level checks of the island API, against a fixture island table and
 * fixture live rooms (`bunx --bun tsc --noEmit -p packages/ui-kit` covers
 * this file; nothing runs it). Each `@ts-expect-error` line must stay an
 * error.
 */
import { Card } from '../ui/index.ts'
import { Island } from './index.ts'

export function IslandApiChecks() {
    return [
        // A hydrated island takes its props and no fallback.
        <Island of={islands.counter} props={{ start: 1, label: 'n' }} />,
        <Island
            // @ts-expect-error a hydrated island has no fallback (it is never a client-only render)
            of={islands.counter}
            props={{ start: 1, label: 'n' }}
            fallback={<Card title="x">x</Card>}
        />,
        // A lazy island takes its server fallback.
        <Island
            of={islands.chart}
            props={{ values: [1] }}
            fallback={<Card title="x">x</Card>}
        />,
        // @ts-expect-error a lazy island needs its server fallback
        <Island of={islands.chart} props={{ values: [] }} />,
        // @ts-expect-error props are typed by the island component
        <Island of={islands.counter} props={{ start: 'one', label: 'n' }} />,
        <Island
            // @ts-expect-error a page-level island takes no wake: the table decides (no late hydrate)
            of={islands.counter}
            props={{ start: 1, label: 'n' }}
            wake="visible"
        />,
        // Live cursors are a room-type capability: the board room declares `cursors: true`.
        <Island of={islands.cursors} props={{ room: boardRoom('b1') }} />,
        // @ts-expect-error page rooms don't declare cursors, so no cursor overlay can point at one
        <Island of={islands.cursors} props={{ room: pageRoom('Home') }} />,
        // Presence works for any declared room.
        <Island
            of={islands.presence}
            props={{ room: pageRoom('Home'), testId: 'p' }}
        />,
        <Island
            // @ts-expect-error a room is a typed ref (`roomRef`), not a path string
            of={islands.presence}
            props={{ room: '/live/room/page/Home', testId: 'p' }}
        />,
        // The notes doc ref is plain JSON (island props).
        <Island
            of={islands.notes}
            props={{ boardId: boardNotesDoc('b1').room.key }}
        />,
    ]
}
