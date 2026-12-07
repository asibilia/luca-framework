import {
    declareLiveRooms,
    docRef,
    docSocket,
    roomRef,
} from '@alecsibilia/ui-kit/live'

/**
 * The app's live rooms, declared once (`packages/ui-kit/docs/ui-kit-live-rooms.md`). Read by the
 * browser (room refs and socket paths: a room type or doc not declared here
 * is a type error), the Worker and room object (`worker/live.ts`:
 * hooks per type, startup error when one is missing), `alchemy.run.ts`
 * (`liveRoomsBindings`) and the wrangler-vs-declaration test.
 *
 * Example policies only (the kit has none of its own):
 * - `page`: presence on any page of the route table, anyone may join;
 * - `plan`: presence, opt-in live cursors, and the collaborative `notes`
 *   doc. Anyone may join (plan pages are public); only the plan's owner and
 *   invited members may edit (`plan_members`, `migrations/0005-*.sql`).
 */
export const LIVE_ROOMS = declareLiveRooms({
    durableObject: {
        binding: 'LIVE_ROOM',
        className: 'LiveRoom',
        migrationTag: 'v2',
    },
    // Upgrades per client IP (all room and doc sockets). Unique per account.
    // Presence opens a socket on every page view (a plan page: 3), so 30/min
    // throttled a fast reader, or a few people behind one office NAT.
    connectLimit: {
        binding: 'LIVE_CONNECT_LIMIT',
        namespaceId: '1002',
        limit: 120,
        period: 60,
    },
    types: {
        page: { presence: true },
        plan: { presence: true, cursors: true, docs: ['notes'] },
    },
    d1Tables: ['plans', 'plan_members', 'sessions'],
})

/**
 * Page room keys: the routes that opt into presence (`presence: true` in
 * `routes.ts`; a test checks the two agree). Not
 * derived from `routes.ts`: browser code imports this file (presence
 * islands), and the route table's lazy page imports would pull every page
 * chunk into the client graph. The server refuses a page room for any
 * other route.
 */
export const PAGE_ROOM_KEYS = ['LiveDemo', 'PlanDetail'] as const

export type PageRoomKey = (typeof PAGE_ROOM_KEYS)[number]

/** Whether a route name has a page room (it opts into presence). */
export function isPageRoomKey(route: string): route is PageRoomKey {
    return (PAGE_ROOM_KEYS as readonly string[]).includes(route)
}

/** Presence for a page (by route name). */
export function pageRoom(route: PageRoomKey) {
    return roomRef({ decl: LIVE_ROOMS, type: 'page', key: route })
}

/** A plan's room (presence, cursors, notes). */
export function planRoom(planId: string) {
    return roomRef({ decl: LIVE_ROOMS, type: 'plan', key: planId })
}

/** Where a plan's notes doc socket lives (`y-websocket` serverPath + roomname). */
export function planNotesSocket(planId: string) {
    return docSocket({ decl: LIVE_ROOMS, room: planRoom(planId), doc: 'notes' })
}

/** The plan notes doc (the kit's collab part takes it as island props). */
export function planNotesDoc(planId: string) {
    return docRef({ decl: LIVE_ROOMS, room: planRoom(planId), doc: 'notes' })
}
