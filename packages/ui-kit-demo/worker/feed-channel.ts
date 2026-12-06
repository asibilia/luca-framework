/**
 * The live feed's Durable Object, `FeedChannel` (bound as `FEED_CHANNEL`
 * in `alchemy.run.ts` / `.ui-kit/wrangler.json`), and the Worker-side route that
 * hands `/live/feed` upgrades to it. Pattern from the armory's live channel
 * (`turbo/packages/armory/api/channel*.ts`).
 *
 * One object (`idFromName("market")`) holds every open page's WebSocket
 * with the hibernation API, so between pushes it is evicted and bills no
 * duration. While at least one socket is open, an alarm wakes it on each
 * `FEED_INTERVAL_MS` boundary to push the clock-derived snapshot
 * (`feedMessageAt`); with no sockets left the alarm is not set again.
 * Nothing is stored except the alarm. `ping` is answered `pong` by the
 * runtime without waking the object. Wire format: `src/schemas/live-feed.schema.ts`.
 *
 * Why a class: Cloudflare constructs a Durable Object with `new`. It stays
 * a thin shell over the functions below. It doesn't extend `DurableObject`
 * from `cloudflare:workers` (that module can't load under `bun test`): a
 * plain class with these handler names is what the runtime calls.
 *
 * Types are structural (the app doesn't load `@cloudflare/workers-types`,
 * which clash with Bun's globals).
 */
import { isAllowedOrigin } from '@alecsibilia/ui-kit/live/server'

import {
    FEED_CHANNEL_PATH,
    FEED_PING,
    feedMessageAt,
    nextFeedPushAt,
} from '../src/lib/live-feed.ts'

/** A server-side socket, as the hibernation API hands it back. */
export interface ChannelSocket {
    send(message: string): void
    close(code?: number, reason?: string): void
}

/** The slice of `DurableObjectState` the channel uses. */
export interface FeedChannelState {
    acceptWebSocket(socket: ChannelSocket): void
    getWebSockets(): ChannelSocket[]
    setWebSocketAutoResponse(pair: unknown): void
    readonly storage: {
        getAlarm(): Promise<number | null>
        setAlarm(scheduledTime: number): Promise<void>
    }
}

/** What only workerd has: the socket pair, the `101`, the auto-response pair. */
export interface ChannelRuntime {
    newPair(): {
        readonly client: ChannelSocket
        readonly server: ChannelSocket
    }
    switchingProtocols(client: ChannelSocket): Response
    autoResponse(request: string, response: string): unknown
    now(): number
}

declare const WebSocketPair: new () => { 0: ChannelSocket; 1: ChannelSocket }
declare const WebSocketRequestResponsePair: new (
    request: string,
    response: string
) => unknown

/** The runtime in workerd. */
export const workerdRuntime: ChannelRuntime = {
    newPair: () => {
        const pair = new WebSocketPair()
        return { client: pair[0], server: pair[1] }
    },
    switchingProtocols: (client) =>
        new Response(null, { status: 101, webSocket: client } as ResponseInit),
    autoResponse: (request, response) =>
        new WebSocketRequestResponsePair(request, response),
    now: () => Date.now(),
}

function isUpgrade(request: Request): boolean {
    return request.headers.get('upgrade')?.toLowerCase() === 'websocket'
}

function expectedUpgrade(): Response {
    return new Response('Expected a WebSocket upgrade', {
        status: 426,
        headers: {
            Upgrade: 'websocket',
            'Content-Type': 'text/plain; charset=utf-8',
        },
    })
}

/** Sends `text` to every socket, past one that throws (gone meanwhile). */
function broadcast(sockets: readonly ChannelSocket[], text: string): void {
    for (const socket of sockets) {
        try {
            socket.send(text)
        } catch {
            // The others still hear.
        }
    }
}

/** Schedules the next push unless one is already set. */
async function ensureAlarm(ctx: FeedChannelState, now: number): Promise<void> {
    if ((await ctx.storage.getAlarm()) === null) {
        await ctx.storage.setAlarm(nextFeedPushAt(now))
    }
}

/** Accepts a page's socket, sends it the current snapshot, starts the pushes. */
export async function channelConnect(
    ctx: FeedChannelState,
    runtime: ChannelRuntime,
    request: Request
): Promise<Response> {
    if (!isUpgrade(request)) return expectedUpgrade()
    const { client, server } = runtime.newPair()
    ctx.acceptWebSocket(server)
    const now = runtime.now()
    server.send(JSON.stringify(feedMessageAt(now)))
    await ensureAlarm(ctx, now)
    return runtime.switchingProtocols(client)
}

/** The alarm: push to every socket, and keep pushing only while any is open. */
export async function channelAlarm(
    ctx: FeedChannelState,
    runtime: ChannelRuntime
): Promise<void> {
    const sockets = ctx.getWebSockets()
    if (sockets.length === 0) return
    const now = runtime.now()
    broadcast(sockets, JSON.stringify(feedMessageAt(now)))
    await ctx.storage.setAlarm(nextFeedPushAt(now))
}

/** Whether an endpoint may send `code` in a close frame. */
function isSendableCode(code: number): boolean {
    if (code >= 1000 && code <= 1003) return true
    if (code >= 1007 && code <= 1014) return true
    return code >= 3000 && code <= 4999
}

export class FeedChannel {
    readonly ctx: FeedChannelState

    constructor(ctx: FeedChannelState) {
        this.ctx = ctx
        ctx.setWebSocketAutoResponse(
            workerdRuntime.autoResponse(FEED_PING.request, FEED_PING.response)
        )
    }

    fetch(request: Request): Promise<Response> {
        return channelConnect(this.ctx, workerdRuntime, request)
    }

    alarm(): Promise<void> {
        return channelAlarm(this.ctx, workerdRuntime)
    }

    /** Client frames other than the auto-answered `ping` are ignored. */
    webSocketMessage(
        _socket: ChannelSocket,
        _message: string | ArrayBuffer
    ): void {}

    /** A page closed its end: close ours with its code when sendable, else 1000. */
    webSocketClose(socket: ChannelSocket, code: number): void {
        socket.close(isSendableCode(code) ? code : 1000)
    }

    /** The runtime closes an errored socket itself. */
    webSocketError(_socket: ChannelSocket, _error: unknown): void {}
}

/** The slice of a `DurableObjectNamespace` the route uses. */
export interface FeedChannelNamespace {
    idFromName(name: string): unknown
    get(id: unknown): { fetch(request: Request): Promise<Response> }
}

/** The single feed object's name: every page follows the same market feed. */
const FEED_OBJECT_NAME = 'market'

function hasNamespace(
    env: unknown
): env is { FEED_CHANNEL: FeedChannelNamespace } {
    const ns = (env as { FEED_CHANNEL?: Partial<FeedChannelNamespace> } | null)
        ?.FEED_CHANNEL
    return typeof ns?.idFromName === 'function' && typeof ns.get === 'function'
}

function forbiddenOrigin(): Response {
    return new Response('Cross-origin WebSocket upgrade refused', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
}

/**
 * Whether an upgrade may open the feed: the kit's live-socket Origin check
 * (`@alecsibilia/ui-kit/live/server`), shared with live rooms. Its `Origin` is the
 * request's own origin or one of `extraOrigins` (the dev server's); a
 * request with no `Origin` is a non-browser client.
 */
export { isAllowedOrigin } from '@alecsibilia/ui-kit/live/server'
/**
 * The Worker's `/live/feed` route: hands the upgrade to the feed's Durable
 * Object, or `undefined` for any other path. A cross-origin upgrade is a
 * 403 (`isAllowedOrigin`). Shared by `worker/index.ts` and the dev channel
 * Worker (the kit's dev Durable Object Worker, which passes the dev server's
 * origins as `extraOrigins`).
 */
export function routeLiveFeed(
    request: Request,
    env: unknown,
    extraOrigins: readonly string[] = []
): Promise<Response> | undefined {
    if (new URL(request.url).pathname !== FEED_CHANNEL_PATH) return undefined
    if (!isUpgrade(request)) return Promise.resolve(expectedUpgrade())
    if (!isAllowedOrigin({ request, extraOrigins }))
        return Promise.resolve(forbiddenOrigin())
    if (!hasNamespace(env)) {
        throw new Error(
            'Worker env missing the Durable Object binding `FEED_CHANNEL`'
        )
    }
    const ns = env.FEED_CHANNEL
    return ns.get(ns.idFromName(FEED_OBJECT_NAME)).fetch(request)
}
