/**
 * A view probe for `src/live/cursors/index.test.ts`: mounts `<LiveCursors>`
 * under Solid's browser build with a fake room hub, feeds welcome, presence
 * and cursor frames, and prints the rendered SVG overlay's attributes and
 * whether any element has a `style` attribute.
 */
import * as web from '@solidjs/web'
import { flush } from 'solid-js'

import { LiveCursors } from '../../src/live/cursors/index.tsx'
import type { CursorRoomRef, RoomServerFrame } from '../../src/live/protocol.ts'
import { createKitScope } from '../../src/runtime/query-scope.ts'
import type { RoomHub, RoomStatus } from '../../src/runtime/room-hub.ts'
import { ScopeProviders } from '../../src/view/app-scope.ts'

const frameListeners = new Set<(frame: RoomServerFrame) => void>()
const statusListeners = new Set<(status: RoomStatus) => void>()

const fakeHub: RoomHub = {
    acquire: () => ({
        onFrame: (fn) => {
            frameListeners.add(fn)
            return () => {
                frameListeners.delete(fn)
            }
        },
        onStatus: (fn) => {
            statusListeners.add(fn)
            fn('Open')
            return () => {
                statusListeners.delete(fn)
            }
        },
        send: () => true,
        welcome: () => undefined,
        presence: () => undefined,
        release: () => {},
    }),
    hold: () => () => {},
    viewerChanged: () => {},
    paths: () => [],
    dispose: () => {},
}

const deliver = (frame: RoomServerFrame) => {
    for (const fn of frameListeners) fn(frame)
}

const baseScope = createKitScope()
const scope = {
    ...baseScope,
    rooms: () => fakeHub,
}

const room: CursorRoomRef = {
    type: 'plan',
    key: 'voltar-main',
    id: 'plan:voltar-main',
    path: '/live/room/plan/voltar-main',
    cursors: true,
}

const surfaceEl = document.createElement('div')
surfaceEl.setAttribute('data-live-cursors-surface', '')
const fixedRect: DOMRect = {
    width: 1000,
    height: 600,
    top: 0,
    left: 0,
    right: 1000,
    bottom: 600,
    x: 0,
    y: 0,
    toJSON: () => ({}),
}
surfaceEl.getBoundingClientRect = () => fixedRect
document.body.append(surfaceEl)

const cleanup = web.render(
    () => (
        <ScopeProviders scope={scope} site={null}>
            <LiveCursors room={room} />
        </ScopeProviders>
    ),
    surfaceEl
)
flush()

deliver({
    t: 'welcome',
    self: 'me',
    room: room.id,
    cursors: true,
    access: 'Reader',
    docs: [],
})
deliver({
    t: 'presence',
    peers: [
        { id: 'me', name: 'Me', kind: 'Member', hue: 20 },
        { id: 'a', name: 'Alice', kind: 'Member', hue: 120 },
    ],
    tabs: 2,
})
deliver({
    t: 'cursors',
    c: [['a', 2500, 140]],
})
flush()

const svg = surfaceEl.querySelector('svg.ui-live-cursors')
const group = svg?.querySelector('g.ui-live-cursor[data-cursor-peer="a"]')
const pointer = group?.querySelector('path.ui-live-cursor__pointer')
const pill = group?.querySelector('rect.ui-live-cursor__pill')
const label = group?.querySelector('text.ui-live-cursor__label')

const before = {
    svgTag: svg?.tagName.toLowerCase() ?? null,
    cursorCount: svg?.getAttribute('data-cursor-count') ?? null,
    transform: group?.getAttribute('transform') ?? null,
    opacity: group?.getAttribute('opacity') ?? null,
    pointerFill: pointer?.getAttribute('fill') ?? null,
    pillFill: pill?.getAttribute('fill') ?? null,
    pillWidth: pill?.getAttribute('width') ?? null,
    labelText: label?.textContent ?? null,
    styledElements: surfaceEl.querySelectorAll('[style]').length,
}

deliver({
    t: 'cursors',
    c: [['a', 7500, 280]],
})
flush()

const groupAfter = svg?.querySelector('g.ui-live-cursor[data-cursor-peer="a"]')
const afterMove = {
    sameGroupNode: group !== null && group === groupAfter,
    transform: groupAfter?.getAttribute('transform') ?? null,
    opacity: groupAfter?.getAttribute('opacity') ?? null,
    styledElements: surfaceEl.querySelectorAll('[style]').length,
}

deliver({
    t: 'cursors',
    c: [['a']],
})
flush()

const afterLeave = {
    opacity: groupAfter?.getAttribute('opacity') ?? null,
    styledElements: surfaceEl.querySelectorAll('[style]').length,
}

cleanup()
surfaceEl.remove()

console.log(JSON.stringify({ before, afterMove, afterLeave }))
