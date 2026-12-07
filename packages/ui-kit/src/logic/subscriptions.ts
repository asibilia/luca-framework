/**
 * Model subscriptions (Elm / Foldkit `subscriptions`), as plain data.
 * Import-free: a `.model.ts` builds them from its state; the kit starts,
 * stops and diffs them (`subscription-runner.ts`).
 *
 * ```ts
 * subscriptions: (model) =>
 *   model.mode === "Live" ? [channel({ url: "/api/live-feed", decode: decodeFeedFrame, toMessage: (f) => ({ _tag: "FramePushed", f }) })] : [],
 * ```
 *
 * Identity: a subscription's `key`. Between two lists, same key = keep
 * running (its message mappers are swapped for the newest ones); new key =
 * start; missing key = stop.
 *
 * - Derived keys (no `key` option): kind + parameters (`every:1000`,
 *   `channel:/live/feed`). Several subscriptions with the same derived key
 *   all run: the runner numbers repeats by position among that key
 *   (`every:1000`, `every:1000#2`), like Elm, where two `Time.every 1000`
 *   with different Messages both fire. Their order in the list is their
 *   identity, so a model that inserts one in front shifts the mapper, not the
 *   timer.
 * - Explicit keys (`{ key: "clock" }`) pin identity regardless of position.
 *   They still include the parameters (`every:1000:clock`,
 *   `channel:<url>:feed`), so a changed URL or interval restarts the
 *   subscription instead of silently keeping the old socket / timer. Two
 *   subscriptions with the same explicit key are a bug: the runner throws in
 *   development and logs (keeping the first) in production.
 */

import type { TaskSubscription } from './browser-tasks.ts'
import type { FileDropSubscription } from './file-commands.ts'

import type {
    Peer,
    RoomAccess,
    RoomRef,
    RoomServerFrame,
} from '../live/protocol.ts'

/** Connection state of a `channel` (sent through `onStatus`). */
export type ChannelStatus = 'Connecting' | 'Open' | 'Closed'

/** Where a subscription's key came from (see the identity rules above). */
export type SubscriptionKeySource = 'derived' | 'explicit'

/** A timer: `toMessage(now)` every `ms` milliseconds. */
export interface EverySubscription<Msg> {
    readonly _tag: 'Every'
    readonly key: string
    readonly keySource: SubscriptionKeySource
    readonly ms: number
    readonly toMessage: (now: number) => Msg
}

/**
 * A WebSocket channel (e.g. a Durable Object feed). Each frame is JSON-
 * parsed, run through `decode` (return `undefined` to drop a frame that
 * does not match the schema), and mapped by `toMessage`. Reconnects with
 * backoff while subscribed.
 */
export interface ChannelSubscription<Msg> {
    readonly _tag: 'Channel'
    readonly key: string
    readonly keySource: SubscriptionKeySource
    /** Absolute `ws(s)://` URL, or a path on this origin (`/api/live-feed`). */
    readonly url: string
    /** `"json"` (default): frames are `JSON.parse`d before `decode`; `"text"`: raw text. */
    readonly frames: 'json' | 'text'
    /** Decode + map in one step (kit-internal shape). */
    readonly receive: (raw: unknown) => Msg | undefined
    readonly onStatus?: (status: ChannelStatus) => Msg
}

/**
 * What a room subscription hears (kit-internal): the shared room socket's
 * status changes and parsed frames, with the connection's latest `welcome`.
 */
export type RoomEvent =
    | {
          readonly _tag: 'Status'
          readonly status: 'Connecting' | 'Open' | 'Closed'
      }
    | {
          readonly _tag: 'Frame'
          readonly frame: RoomServerFrame
          readonly welcome:
              | Extract<RoomServerFrame, { readonly t: 'welcome' }>
              | undefined
      }

/**
 * A live room (`presence(...)`, `roomSaved(...)`): rides the page's one
 * shared socket for that room (`KitScope.rooms()`), however many models
 * and kit parts use it.
 */
export interface RoomSubscription<Msg> {
    readonly _tag: 'Room'
    readonly key: string
    readonly keySource: SubscriptionKeySource
    /** The room socket path (`RoomRef.path`). */
    readonly path: string
    /** Event -> Message (kit-internal shape); `undefined` drops it. */
    readonly receive: (event: RoomEvent) => Msg | undefined
}

export type Subscription<Msg> =
    | EverySubscription<Msg>
    | ChannelSubscription<Msg>
    | RoomSubscription<Msg>
    | FileDropSubscription<Msg>
    | TaskSubscription<Msg>

/**
 * Who is in a room, as a model sees it (`presence({ room, toMessage })`).
 *
 * - `Connecting`: the socket is (re)connecting; no list yet.
 * - `Here`: the latest list. `peers` dedupes a signed-in user's tabs (each
 *   anonymous tab is its own `Guest` peer); `tabs` counts sockets; `self`
 *   is this tab's peer id (skip it for "others"); `access` is what the
 *   viewer may do with the room's docs.
 * - `Offline`: the socket closed; the kit is reconnecting with backoff.
 */
export type RoomPresence =
    | { readonly _tag: 'Connecting' }
    | {
          readonly _tag: 'Here'
          readonly self: string
          readonly peers: readonly Peer[]
          readonly tabs: number
          readonly access: RoomAccess
      }
    | { readonly _tag: 'Offline' }

/**
 * Presence of a live room as Messages, for any model (page model or
 * island model). The page shares one socket per room with every other
 * user of it (another `presence`, `<LiveCursors>`, the collab part).
 * Cursor frames never reach `toMessage` (they are drawn by `<LiveCursors>`
 * and stay out of the Message trace).
 *
 * @param args.room - A declared room (`roomRef({ decl: LIVE_ROOMS, type, key })`).
 * @param args.toMessage - Presence -> Message. Keep it a plain wrapper; decide in `update`.
 *
 * @example
 * ```ts
 * subscriptions: (model) => [presence({ room: model.room, toMessage: (p) => ({ _tag: "PresenceChanged", presence: p }) })]
 * ```
 */
export function presence<Msg>({
    room,
    toMessage,
}: {
    readonly room: RoomRef
    readonly toMessage: (presence: RoomPresence) => Msg
}): RoomSubscription<Msg> {
    return {
        _tag: 'Room',
        key: `room:${room.path}:presence`,
        keySource: 'derived',
        path: room.path,
        receive: (event) => {
            if (event._tag === 'Status') {
                if (event.status === 'Connecting')
                    return toMessage({ _tag: 'Connecting' })
                if (event.status === 'Closed')
                    return toMessage({ _tag: 'Offline' })
                return undefined
            }
            const frame = event.frame
            if (frame.t !== 'presence') return undefined
            return toMessage({
                _tag: 'Here',
                self: event.welcome?.self ?? '',
                peers: frame.peers,
                tabs: frame.tabs,
                access: event.welcome?.access ?? 'Reader',
            })
        },
    }
}

/** A doc of the room was persisted by its `persist` hook (the room's `saved` frame). */
export interface RoomDocSaved {
    readonly doc: string
    /** Epoch ms, room clock. */
    readonly at: number
}

/**
 * The room's `saved` frames as Messages: a collaborative doc's persisted
 * copy changed, so a model can `Refetch` the query that reads it (the
 * doc's contents never become Messages). Shares the room's one socket.
 *
 * @example
 * ```ts
 * subscriptions: (model) => [roomSaved({ room: planRoom(model.planId), toMessage: (saved) => ({ _tag: "NotesSaved", doc: saved.doc }) })]
 * // update: NotesSaved -> [model, [refetch<typeof planCollabQueries>("planCollab")("notes")]]
 * ```
 */
export function roomSaved<Msg>({
    room,
    toMessage,
}: {
    readonly room: RoomRef
    readonly toMessage: (saved: RoomDocSaved) => Msg
}): RoomSubscription<Msg> {
    return {
        _tag: 'Room',
        key: `room:${room.path}:saved`,
        keySource: 'derived',
        path: room.path,
        receive: (event) =>
            event._tag === 'Frame' && event.frame.t === 'saved'
                ? toMessage({ doc: event.frame.doc, at: event.frame.at })
                : undefined,
    }
}

/**
 * Sends `toMessage(Date.now())` every `ms` ms while it is in the list.
 * Two `every` with the same `ms` both run (see the identity rules above).
 *
 * @example
 * ```ts
 * every({ ms: 1000, toMessage: (now) => ({ _tag: "ClockTicked", now }) })
 * ```
 */
export function every<Msg>({
    ms,
    toMessage,
    key: explicit,
}: {
    readonly ms: number
    readonly toMessage: (now: number) => Msg
    /** Pins identity (two `every` with the same `ms` and key are one). */
    readonly key?: string
}): EverySubscription<Msg> {
    return explicit === undefined
        ? {
              _tag: 'Every',
              key: `every:${ms}`,
              keySource: 'derived',
              ms,
              toMessage,
          }
        : {
              _tag: 'Every',
              key: `every:${ms}:${explicit}`,
              keySource: 'explicit',
              ms,
              toMessage,
          }
}

/**
 * Listens to a WebSocket channel while it is in the list.
 *
 * @param args.url - `ws(s)://...` or a same-origin path.
 * @param args.decode - Schema-ish decoder over the frame (parsed JSON, or the raw
 *   text with `frames: "text"`); `undefined` drops it.
 * @param args.toMessage - Decoded frame -> Message.
 * @param args.onStatus - Connection state -> Message (optional).
 * @param args.frames - `"json"` (default) or `"text"`.
 * @param args.key - Pins identity (optional; the URL stays part of the key).
 *
 * @example
 * ```ts
 * channel({ url: {
 *   url: "/api/live-feed",
 *   decode: decodeLiveFeedFrame,
 *   toMessage: (frame) => ({ _tag: "FramePushed", frame }),
 *   onStatus: (status) => ({ _tag: "ChannelStatusChanged", status }),
 * } })
 * ```
 */
export function channel<T, Msg, Raw = unknown>({
    url,
    decode,
    toMessage,
    onStatus,
    frames,
    key,
}: {
    readonly url: string
    readonly decode: (raw: Raw) => T | undefined
    readonly toMessage: (value: T) => Msg
    readonly onStatus?: (status: ChannelStatus) => Msg
    readonly frames?: 'json' | 'text'
    readonly key?: string
}): ChannelSubscription<Msg> {
    return {
        _tag: 'Channel',
        key: key === undefined ? `channel:${url}` : `channel:${url}:${key}`,
        keySource: key === undefined ? 'derived' : 'explicit',
        url,
        frames: frames ?? 'json',
        receive: (raw) => {
            const value = decode(raw as Raw)
            return value === undefined ? undefined : toMessage(value)
        },
        onStatus,
    }
}
