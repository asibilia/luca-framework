# UI kit: live rooms

Presence, live cursors and collaborative documents on Cloudflare Durable Objects. One room is one Durable Object (`idFromName("<type>:<key>")`) holding hibernating WebSockets. The kit owns the protocol, the room object, the Worker route, the bindings and the cost guardrails; the app declares room types and supplies policy hooks. Owner decisions are in [ui-kit-rules.md](ui-kit-rules.md) ("Multiplayer"); how rooms survive a client navigation is in [ui-kit-page-transitions.md](ui-kit-page-transitions.md).

| Part | Where (`packages/ui-kit/src/`) | Runs in |
| --- | --- | --- |
| `/live`: `declareLiveRooms`, typed refs (`roomRef`, `docRef`, `docSocket`), frames, `LIVE_TIMING`, `CollabStatus` | `live/protocol.ts`, `live/declaration.ts`, `live/collab-status.ts` | everywhere (no Effect, Solid, DOM or Yjs) |
| `/live/server`: `createLiveRooms` (Worker route + room class), hook types, `liveRoomsEnv`, `isAllowedOrigin` | `live/server/*` | Worker and room object (Yjs loaded lazily for docs only) |
| `/logic`: `presence({ room, toMessage })`, `roomSaved({ room, toMessage })`, `RoomPresence` | `logic/subscriptions.ts` | models (pure data) |
| Room hub: one ref-counted socket per room per page, reconnects, viewer changes | `runtime/room-hub.ts` (on the page scope) | browser |
| `/live/cursors`: `<LiveCursors room>` (its default export is the island) | `live/cursors/index.tsx`, `cursor-engine.ts` | browser island |
| `/elements/editor`: `<CollabText doc send>`, `CollabTextSurface`, `CodeEditorSurface` (Yjs doc, the kit's doc provider, the CodeMirror surfaces; optional peers) | `elements/editor/*` | client-only island |
| `/ui`: `<CursorSurface>` | `ui/components/layout.tsx` | static |
| `/alchemy`: `liveRoomsBindings` | `alchemy/live-rooms.ts` | Node |

## The one declaration

```ts
// src/live-rooms.ts (imported by browser, Worker, room and the resource declaration)
export const LIVE_ROOMS = declareLiveRooms({
    durableObject: { binding: 'LIVE_ROOM', className: 'LiveRoom', migrationTag: 'v2' },
    connectLimit: { binding: 'LIVE_CONNECT_LIMIT', namespaceId: '1002', limit: 120, period: 60 },
    types: {
        page: { presence: true },                                 // presence on opted-in routes
        plan: { presence: true, cursors: true, docs: ['notes'] }, // cursors opt-in, a Yjs doc
    },
    d1Tables: ['plans', 'plan_members', 'sessions'],              // what the hooks touch
})
export const planRoom = (planId: string) => roomRef({ decl: LIVE_ROOMS, type: 'plan', key: planId })
```

Per type: `presence` (default on), `cursors` (default off), `docs` (names; default none), `maxSockets` (default 64). Malformed names throw at load; `roomRef({ decl: LIVE_ROOMS, type: 'nope', key: k })` and a `docSocket` on a doc-less room are type errors.

The declaration goes into the app's resource declaration (`defineResources({ liveRooms: LIVE_ROOMS })`), so everything else derives from it:

- **Alchemy:** `uiKitWorker` (and `uiKitApp`, built on it) adds the `LiveRoom` Durable Object namespace (SQLite storage, class migration) and the connect rate limit.
- **Local workerd:** the Vite plugin and `ui-kit preview` write the same bindings into `.ui-kit/wrangler.json`; under `vite dev` the room runs in the kit's dev side Worker, with `/live/*` proxied to it. There is no hand-written wrangler file to drift.
- **Server:** the room bindings are reached through `liveRoomsEnv({ decl, env })`, which throws naming the missing binding. They are not in the app's Effect `Bindings` service: only the Worker route and the room use them, outside Effect.
- **Startup:** `createLiveRooms` throws if the hooks miss a declared type or name an undeclared type or doc; the hooks object is typed from the declaration, so a missing type is also a type error.

## Server: hooks and wiring

```ts
// src/server/room-hooks.ts (app policy: plain async D1, no Effect)
export const liveRoomHooks: LiveRoomsHooks<typeof LIVE_ROOMS, unknown> = {
    resolveUser: (request, env) => liveUserOf(request, lazyAppEnv(env).DB, Date.now()),
    types: {
        page: { key: (k) => PAGE_KEYS.has(k), authorize: (_u, _r, action) => action === 'join' },
        plan: {
            authorize: (user, room, action, { env, now }) =>
                action === 'join' ? planExists(db, room.key) : mayEditPlan(db, user, room.key, now),
            docs: { notes: { maxBytes: 64 * 1024, seed, persist: { debounceMs: 2000, run } } },
        },
    },
}
// worker/live.ts
export const liveRooms = createLiveRooms({ decl: LIVE_ROOMS, hooks: liveRoomHooks })
export const routeLive = (request, env, extraOrigins) =>
    routeLiveFeed(request, env, extraOrigins) ?? liveRooms.route(request, env, extraOrigins ? { extraOrigins } : undefined)
// worker/objects.ts (re-exported by worker/index.ts)
export const LiveRoom = liveRooms.RoomObject
```

`createWorker({ live: routeLive })` asks the live router before anything else. The demo's `resolveUser` uses the kit's `sessions.resolve`, so a room sees the same session as a page.

Signatures (`packages/ui-kit/src/live/server/types.ts`):

```ts
type LiveUser = { _tag: 'Member'; userId; name; session } | { _tag: 'Guest' }
authorize(user, room, action: 'join' | 'edit', ctx: { env; now }): boolean | Promise<boolean>
DocHooks = { maxBytes?; seed?(room, ctx); persist?: { debounceMs?; run(snapshot: { room; doc; text; state }, ctx) } }
createLiveRooms({ decl, hooks: { resolveUser; types; recheckEditMs? } }) -> { decl, route(request, env, { extraOrigins? }), RoomObject }
```

**Before an upgrade, the Worker route checks, in order:** the path, the declared type and doc and the key's shape, and the type's `key` hook (404); the upgrade header (426); the `Origin` (403); the connect limit per `CF-Connecting-IP` (429). Then `resolveUser`, then `authorize(..., 'join')` (403; return `false` for a room that doesn't exist). For a type with docs, `authorize(..., 'edit')` picks Editor or Reader. It forwards only the WebSocket handshake headers plus `x-live-identity`: the cookie and any client-sent identity never reach the room.

**The room:**

- **Presence:** every join and leave broadcasts the whole list. A member's tabs share one peer id; each guest tab is its own peer.
- **Cursors:** frames are rate-limited per socket and dropped when the sender is alone; fan-out is batched every 50 ms; a peer never receives its own cursor. The room drops cursor frames for types without `cursors`.
- **Docs:** the y-websocket sync and awareness protocol. Updates go into the room's SQLite (compacted past 200 rows); writes past `maxBytes` (kit default 256 KB) are refused. A Reader's writes get `permission-denied`. After the debounce, the alarm runs `persist`, then sends `{"t":"saved"}`. A throw keeps the doc due and workerd retries the alarm.
- **Storage:** a room with no docs writes nothing.

**Sign-out and revocation: re-check on edit (chosen).** A writing socket re-runs `authorize(..., 'edit')` at most every `recheckEditMs` (30 s). The demo's edit check joins `sessions`, so a signed-out, expired or removed session fails it, and the room closes all of that session's sockets with code **4403**; the client reconnects as whoever it now is. The alternative, closing sockets at sign-out, needs a user-to-rooms index: a write on every connect, or another Durable Object per user. That puts a cost on the cheap presence path to protect what presence exposes, which is only a display name. Editing, the privileged action, is what gets re-checked.

**The `persist` exception (owner-approved).** A room may write D1 from its alarm, outside the mutation registry. The demo writes `plans.notes`, which the notes query serves (never shared-cached) for SSR, JS-off readers and the editor's fallback.

## Wire protocol (summary; full comments in `live/protocol.ts`)

| Socket | Path | Frames |
| --- | --- | --- |
| room | `/live/room/<type>/<key>` | Server to client JSON: `welcome {self, room, cursors, access, docs}`, `presence {peers, tabs}`, `cursors {c}`, `saved {doc, at}`. Client to server text: `c <x 0..10000> <y px>`, `l` (left), `ping` (answered `pong` without waking the room). |
| doc | `/live/room/<type>/<key>/doc/<doc>` | y-websocket binary (sync, awareness, auth, query-awareness). A stock `WebsocketProvider` works against it. |

Refusals before the upgrade are plain HTTP: 403, 404, 426, 429, or 503 (room full). Close code 4403 means access changed.

## Client

```ts
// any model (page model or island model): presence as Messages
subscriptions: (model) => [presence({ room: model.room, toMessage: (p) => ({ _tag: 'PresenceChanged', presence: p }) })],
// RoomPresence = Connecting | Here { self, peers, tabs, access } | Offline

// the notes card: only status Messages, and `saved` -> refetch the saved copy
subscriptions: (m) => [roomSaved({ room: planRoom(m.planId), toMessage: (s) => ({ _tag: 'DocSaved', doc: s.doc }) })],

// islands.ts
liveCursors: { wake: 'load', load: () => import('./islands/presence-cursors-island.tsx') },
// presence-cursors-island.tsx: export { default } from '@alecsibilia/ui-kit/live/cursors'

// the plan page (static): cursors are drawn over <CursorSurface>
<CursorSurface>
    ...
    <Island of={islands.planNotes} props={{ planId }} />    // card + <Query> + nested lazy editor
    <Island of={islands.liveCursors} props={{ room: planRoom(planId) }} />
</CursorSurface>

// the editor island (client-only, `fallback` = the saved copy)
<CollabText doc={props.doc} send={props.send} label="Plan notes" ... />

// mutations that change who is looking or what they may do
signOut: { run: signOut, invalidates: [...], changesAccess: true },
```

The demo's live code: `packages/ui-kit/examples/demo/src/live-rooms.ts`, `src/server/room-hooks.ts`, `src/models/presence.model.ts`, `src/models/plan-notes.model.ts`, `src/islands/presence-room-island.tsx`, `src/islands/plan-notes-island.tsx`, `src/islands/plan-notes-editor-island.lazy.tsx`.

### Decisions

- **One socket per room per page.** The room hub lives on the page scope; every user of a room (`presence` and `roomSaved` subscriptions, `<LiveCursors>`, `<CollabText>`) takes a handle, and the last release closes the socket. Frames are parsed once; the latest `welcome` and `presence` are kept, so a late subscriber hears the current list at once.
- **Cursors are a room-type capability, not a route flag.** The server already enforces it per type, so a route flag would be a second list. `roomRef` carries the capability as a literal type (`RoomRef<'plan', true>`), and `<LiveCursors room>` takes only a `CursorRoomRef`: pointing the cursor island at a page room is a type error (`packages/ui-kit/src/view/island-api.check.tsx`). Where cursors appear is where the app places the island. `ui-kit/interactive-only-in-islands` reports `<LiveCursors>` or `<CollabText>` written in a static file.
- **Cursors never become Messages.** The cursor engine keeps a position signal and a label signal per peer, read by SVG presentation attributes (`transform`, `opacity`, `fill`) with no `style` attribute, so a received frame costs one `transform` attribute write per moved cursor. It sends only when the room allows cursors and someone else is present, at most one frame per 50 ms, `l` and then silence while the tab is hidden.
- **The collab part brings its own provider** (same wire format as y-websocket, over `y-protocols`). No idle traffic: a lone idle editor sends nothing; a `ping` goes only when the viewer edits after a quiet spell, and no answer within 10 s means a dead socket. Awareness renewals stop 30 s after the last local edit; a hidden tab clears its awareness at once and closes the doc socket after 30 s. Readers never write. It also drops y-websocket's cross-tab BroadcastChannel and its bundle.
- **Access comes from the room, not props.** `<CollabText>` reads `access` from the room's `welcome`, so it turns read-only the moment the room refuses a write; when the room socket comes back as someone else, the doc socket reconnects too.
- **Viewer and access changes reopen rooms.** A mutation declared `changesAccess: true` (sign-in, sign-out, rename, invite) reopens this page's room sockets after `Ok` and tells the origin's other tabs to do the same (BroadcastChannel). 4403 reconnects at once; the 30 s edit re-check is the backstop (a no-JS sign-out).
- **Small always-on parts hydrate at load; the editor is lazy.** A lazy `idle` presence or cursor island cost 5 to 10 ms more main-thread script (4x throttle) than hydrating it in the page's one pass. The editor (CodeMirror + Yjs, ~121 kB gzip) is a nested `wake: 'visible'` island over the saved copy, so JS-off readers and first paint get the text.
- **Lazy islands wait for hydration.** An `idle` wake can fire while Solid's hydration phase is open, and a client render then takes the hydration path and throws; the kit renders a woken lazy island only after the page's hydration.
- **Page presence is opt-in per route** (owner, 2026-12-05): `presence: true` in the route table. A page without it ships no presence code and opens no page socket. The page room keys the server accepts (`PAGE_ROOM_KEYS` in the demo's `live-rooms.ts`) must be exactly the routes with `presence: true`; they are not derived from `routes.ts`, because browser code imports `live-rooms.ts` and the route table's page thunks would pull every page chunk into the client graph.
- **Connect limit 120 per minute per IP** in the demo: presence opens a socket on every page view (a plan page: three), so 30 throttled a fast reader or a few people behind one NAT.
- **`channel(...)` subscriptions** (the demo's live feed, its own Durable Object) are not on the hub and reconnect per page.

### Contract (timings in `LIVE_TIMING`)

1. One room socket per room per page (per document with client navigation, held across a swap), opened after hydration settles. Jittered backoff 1 s to 30 s. 4403 reconnects at once.
2. Presence frames become Messages: `Here { self, peers, tabs, access }`, `Connecting`, `Offline`. The demo counts `peers` (a member's tabs once, each guest tab once; no guest cookie, by design).
3. Cursors never become Messages.
4. Docs live in an island; the Y.Doc never enters a model. The host model gets `CollabStatusChanged` (`Connecting | Synced | ReadOnly | Offline`) and, through `roomSaved`, a cue to refetch the saved copy.
5. No keepalive timers anywhere.

## Costs (Workers Paid)

Prices from Cloudflare's pricing pages: Durable Object requests $0.15 per million after 1 M (incoming WebSocket messages count 20:1, outgoing are free); duration $12.50 per million GB-s after 400 k, at 128 MB per object, and a hibernated object bills none; SQLite rows written $1.00 per million after 50 M; Workers requests $0.30 per million after 10 M. The estimates below are arithmetic from those prices, not billed measurements.

| Capability | Per unit | Example |
| --- | --- | --- |
| Presence | Per visit: 1 Worker request, 1 DO request, about 1 close; D1 reads only for `resolveUser` with a cookie and `authorize`; 0 storage; hibernated between events | 1 M visits a month: about $0.15 of requests, plus up to ~$11 of duration in the worst case |
| Cursors | At 20 frames/s, 25% of the time: 15 billed requests per user-minute; the room stays awake while anyone moves (7.68 GB-s per room-minute) | 100 rooms of 5 people, 8 h a day: ~$150 a month, ~90% duration |
| Collab docs | ~20 billed requests per typing minute; ~200 SQLite rows per typing minute, compacted; at most one D1 `persist` per debounce per active doc | 1000 typing-hours a month: ~$0.03 of requests, rows within the included amount |
| Idle open editor | Without the client guards, awareness renewals wake the room ~2/3 of the time (~$87 a month for 100 rooms open 8 h a day); with them, about 0 | |
| Worker CPU | Only the upgrade (checks, ~1 D1 read, the forward). Rooms bill duration, not CPU. | |

**What keeps rooms asleep:** no server timers except the 50 ms cursor flush (armed only by a cursor frame with someone else present); the only alarm is a pending `persist`; no server heartbeats; `ping` auto-answered without waking the room; presence-only rooms never touch storage.

## Tests and what isn't verified

- Kit: `packages/ui-kit/src/live/**/*.test.ts` (protocol and refs, the route's refusals and identity forwarding, presence dedupe and socket cap, cursor batching, two-client Yjs convergence, reader writes refused, persist and `saved`, compaction, the 4403 re-check), `src/runtime/room-hub.test.ts`, `src/live/cursors/cursor-engine.probe.ts`, `src/elements/editor/doc-provider.test.ts`; fakes in `/test` (`fakeRoom`).
- Demo: the browser pass in `packages/ui-kit/examples/demo/tests/e2e/client-nav.e2e.ts`.
- Not verified: deployed billing and hibernation timing; whether auto-answered `ping` frames are billed; more than about five peers in a room; browsers other than headless Chromium; mobile pointers (cursors use `pointermove`); a silently dead presence socket (the room socket sends no pings); an invitee's open editor turns editable only when its sockets reconnect (there is no cross-user notify).
