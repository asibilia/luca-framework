import { acceptsFile, listenForDrops } from './browser-files.ts'
import { runBrowserTask } from './browser-tasks.ts'
import type { RoomHub } from './room-hub.ts'

import type { TaskSubscription } from '../logic/browser-tasks.ts'
import { IS_DEV } from '../logic/dev.ts'
import type { FileDropSubscription } from '../logic/file-commands.ts'
import type {
    ChannelStatus,
    ChannelSubscription,
    EverySubscription,
    RoomSubscription,
    Subscription,
} from '../logic/subscriptions.ts'

/**
 * Runs a model's subscriptions in the browser: `update(list)` diffs the new
 * list against the running one by `key` (start new, stop missing, keep the
 * rest with their newest message mappers); `stop()` ends everything. No
 * Solid: `createModel` calls it after hydration settles and after every
 * Message. Unit-tested with fake sockets / timers.
 */

/** The slice of `WebSocket` the runner uses (injectable for tests). */
export interface SocketLike {
    onopen: ((event: unknown) => void) | null
    onmessage: ((event: { readonly data: unknown }) => void) | null
    onclose: ((event: unknown) => void) | null
    onerror: ((event: unknown) => void) | null
    close(): void
}

export interface SubscriptionRunnerDeps {
    readonly openSocket: (url: string) => SocketLike
    readonly setInterval: (fn: () => void, ms: number) => unknown
    readonly clearInterval: (handle: unknown) => void
    readonly setTimeout: (fn: () => void, ms: number) => unknown
    readonly clearTimeout: (handle: unknown) => void
    readonly now: () => number
    /** `[0, 1)`; reconnect jitter. Defaults to `Math.random`. */
    readonly random?: () => number
    /**
     * The page's room hub (`KitScope.rooms`), for `presence` / `roomSaved`.
     * Room subscriptions without one log an error and do nothing.
     */
    readonly rooms?: () => RoomHub
    /**
     * Schedules `fn` on the next animation frame (task progress). Defaults
     * to `requestAnimationFrame`, or a 16 ms `setTimeout` without one.
     */
    readonly requestFrame?: (fn: () => void) => unknown
    readonly cancelFrame?: (handle: unknown) => void
}

export interface SubscriptionRunner<Msg> {
    readonly update: (subscriptions: readonly Subscription<Msg>[]) => void
    readonly stop: () => void
    /** Running keys (tests / debugging). */
    readonly keys: () => readonly string[]
}

export const RECONNECT_MIN_MS = 1000
export const RECONNECT_MAX_MS = 30_000
/**
 * A socket must stay open this long before the backoff resets. A server
 * that accepts and closes at once (overloaded, rejecting) keeps backing off
 * to the cap instead of being retried every second forever.
 */
export const STABLE_OPEN_MS = 10_000
/** A task's progress Messages are at least this far apart (ten a second at most). */
export const TASK_PROGRESS_MIN_MS = 100

/**
 * "Equal jitter": half the step fixed, half random, so many tabs dropped by
 * one deploy don't reconnect in lockstep, and no retry is ever immediate.
 */
export function jitteredDelay({
    step,
    random,
}: {
    readonly step: number
    readonly random: number
}): number {
    return Math.round(step / 2 + (step / 2) * random)
}

/** Resolves a same-origin path to a `ws(s)://` URL. */
export function socketUrl(url: string): string {
    if (/^wss?:\/\//.test(url)) return url
    if (typeof location === 'undefined') return url
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${scheme}//${location.host}${url.startsWith('/') ? url : `/${url}`}`
}

function browserDeps(rooms?: () => RoomHub): SubscriptionRunnerDeps {
    return {
        rooms,
        openSocket: (url) =>
            new WebSocket(socketUrl(url)) as unknown as SocketLike,
        setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
        clearInterval: (h) =>
            globalThis.clearInterval(h as ReturnType<typeof setInterval>),
        setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
        clearTimeout: (h) =>
            globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
        now: () => Date.now(),
        random: () => Math.random(),
        ...(typeof requestAnimationFrame === 'function' ? frameDeps() : {}),
    }
}

function frameDeps(): Pick<
    SubscriptionRunnerDeps,
    'requestFrame' | 'cancelFrame'
> {
    return {
        requestFrame: (fn) => requestAnimationFrame(() => fn()),
        cancelFrame: (h) => cancelAnimationFrame(h as number),
    }
}

interface Running<Msg> {
    current: Subscription<Msg>
    stop: () => void
}

function parseFrame(data: unknown): unknown {
    if (typeof data !== 'string') return data
    try {
        return JSON.parse(data) as unknown
    } catch {
        return undefined
    }
}

/** Browser deps with the page's room hub (kit-internal; `createModel` uses it). */
export function browserRunnerDeps(
    rooms?: () => RoomHub
): SubscriptionRunnerDeps {
    return browserDeps(rooms)
}

/**
 * Creates a runner that delivers subscription Messages through `send`.
 *
 * @param send - The model's `send`.
 * @param deps - Socket and timer functions (browser globals by default).
 *
 * @example
 * ```ts
 * const runner = createSubscriptionRunner({ send });
 * runner.update([every({ ms: 1000, toMessage: () => ({ _tag: "Tick" }) })]);
 * runner.update([]); // stops the timer
 * ```
 */
export function createSubscriptionRunner<Msg>({
    send,
    deps = browserDeps(),
}: {
    readonly send: (msg: Msg) => void
    readonly deps?: SubscriptionRunnerDeps
}): SubscriptionRunner<Msg> {
    const running = new Map<string, Running<Msg>>()

    /** Rides the page's shared room socket; releasing the handle may close it. */
    const startRoom = (
        entry: { current: Subscription<Msg> },
        sub: RoomSubscription<Msg>
    ) => {
        const hub = deps.rooms?.()
        if (!hub) {
            console.error(
                `[subscriptions] ${sub.key}: no room hub (create the model inside <AppScope> / an island).`
            )
            return () => {}
        }
        const handle = hub.acquire(sub.path)
        let stopped = false
        const deliver = (
            event: Parameters<RoomSubscription<Msg>['receive']>[0]
        ) => {
            if (stopped) return
            const msg = (entry.current as RoomSubscription<Msg>).receive(event)
            if (msg !== undefined) send(msg)
        }
        handle.onStatus((status) => deliver({ _tag: 'Status', status }))
        // A late subscriber hears the current list at once (the room only re-sends it on join / leave).
        const known = handle.presence()
        if (known)
            deliver({ _tag: 'Frame', frame: known, welcome: handle.welcome() })
        handle.onFrame((frame) =>
            deliver({ _tag: 'Frame', frame, welcome: handle.welcome() })
        )
        return () => {
            stopped = true
            handle.release()
        }
    }

    /** Rides the page's one shared window drop listener. */
    const startFileDrop = (entry: { current: Subscription<Msg> }) => {
        let stopped = false
        const stopListening = listenForDrops((file, share) => {
            const latest = entry.current as FileDropSubscription<Msg>
            if (stopped || !acceptsFile({ accept: latest.accept, file })) return
            send(latest.toMessage(share()))
        })
        return () => {
            stopped = true
            stopListening()
        }
    }

    const requestFrame =
        deps.requestFrame ?? ((fn: () => void) => deps.setTimeout(fn, 16))
    const cancelFrame = deps.cancelFrame ?? deps.clearTimeout

    /**
     * Runs a long browser task. Progress is held as the newest value and
     * sent on an animation frame, no sooner than `TASK_PROGRESS_MIN_MS`
     * after the last one; a pending value is flushed before the result.
     * Stopping aborts the run (the task shuts its workers down on the
     * signal) and drops anything it would still deliver.
     */
    const startTask = (
        entry: { current: Subscription<Msg> },
        sub: TaskSubscription<Msg>
    ) => {
        const controller = new AbortController()
        let stopped = false
        let pending: { readonly value: unknown } | undefined
        let frameHandle: unknown
        let lastSentAt = Number.NEGATIVE_INFINITY
        const latest = () => entry.current as TaskSubscription<Msg>
        const sendProgress = () => {
            const value = pending
            pending = undefined
            const toMsg = latest().onProgress
            if (value === undefined || !toMsg) return
            lastSentAt = deps.now()
            send(toMsg(value.value))
        }
        const onFrame = () => {
            frameHandle = undefined
            if (stopped || pending === undefined) return
            if (deps.now() - lastSentAt < TASK_PROGRESS_MIN_MS) {
                frameHandle = requestFrame(onFrame)
                return
            }
            sendProgress()
        }
        const progress = (value: unknown) => {
            if (stopped) return
            pending = { value }
            if (frameHandle !== undefined) return
            frameHandle = requestFrame(onFrame)
        }
        const cancelPendingFrame = () => {
            if (frameHandle !== undefined) cancelFrame(frameHandle)
            frameHandle = undefined
        }
        void runBrowserTask({
            task: sub.task,
            input: sub.input,
            signal: controller.signal,
            progress,
        }).then((result) => {
            if (stopped) return
            cancelPendingFrame()
            sendProgress()
            // The progress Message may have stopped this run (its model left
            // the running state or changed the key); a stopped run sends nothing.
            if (stopped) return
            stopped = true
            send(latest().toMessage(result))
        })
        return () => {
            const wasRunning = !stopped
            stopped = true
            pending = undefined
            cancelPendingFrame()
            if (wasRunning) controller.abort()
        }
    }

    const startEvery = (
        entry: { current: Subscription<Msg> },
        sub: EverySubscription<Msg>
    ) => {
        const handle = deps.setInterval(() => {
            const latest = entry.current as EverySubscription<Msg>
            send(latest.toMessage(deps.now()))
        }, sub.ms)
        return () => deps.clearInterval(handle)
    }

    const startChannel = (
        entry: { current: Subscription<Msg> },
        sub: ChannelSubscription<Msg>
    ) => {
        let stopped = false
        let socket: SocketLike | undefined
        let retryHandle: unknown
        let stableHandle: unknown
        let step = RECONNECT_MIN_MS
        const random = deps.random ?? Math.random
        const latest = () => entry.current as ChannelSubscription<Msg>
        const status = (s: ChannelStatus) => {
            const toMsg = latest().onStatus
            if (toMsg && !stopped) send(toMsg(s))
        }
        const clearStable = () => {
            if (stableHandle !== undefined) deps.clearTimeout(stableHandle)
            stableHandle = undefined
        }
        const connect = () => {
            retryHandle = undefined
            if (stopped) return
            status('Connecting')
            let ws: SocketLike
            try {
                ws = deps.openSocket(sub.url)
            } catch (error) {
                console.error(
                    `[subscriptions] channel ${sub.url} failed to open:`,
                    error
                )
                scheduleReconnect()
                return
            }
            socket = ws
            ws.onopen = () => {
                if (socket !== ws || stopped) return
                clearStable()
                stableHandle = deps.setTimeout(() => {
                    stableHandle = undefined
                    if (socket === ws) step = RECONNECT_MIN_MS
                }, STABLE_OPEN_MS)
                status('Open')
            }
            ws.onmessage = (event) => {
                if (stopped) return
                const current = latest()
                const frame =
                    current.frames === 'text'
                        ? event.data
                        : parseFrame(event.data)
                const msg = current.receive(frame)
                if (msg !== undefined) send(msg)
            }
            ws.onerror = () => {}
            ws.onclose = () => {
                if (socket !== ws || stopped) return
                socket = undefined
                clearStable()
                status('Closed')
                scheduleReconnect()
            }
        }
        const scheduleReconnect = () => {
            if (stopped) return
            retryHandle = deps.setTimeout(
                connect,
                jitteredDelay({ step, random: random() })
            )
            step = Math.min(step * 2, RECONNECT_MAX_MS)
        }
        connect()
        return () => {
            stopped = true
            clearStable()
            if (retryHandle !== undefined) deps.clearTimeout(retryHandle)
            const ws = socket
            socket = undefined
            ws?.close()
        }
    }

    /**
     * Registers the entry BEFORE starting it: starting may send a Message
     * synchronously (a channel's `Connecting` status), which re-diffs the
     * list; the re-entrant diff must already see this key as running.
     */
    const start = (key: string, sub: Subscription<Msg>): void => {
        const entry: Running<Msg> = { current: sub, stop: () => {} }
        running.set(key, entry)
        entry.stop =
            sub._tag === 'Every'
                ? startEvery(entry, sub)
                : sub._tag === 'Room'
                  ? startRoom(entry, sub)
                  : sub._tag === 'FileDrop'
                    ? startFileDrop(entry)
                    : sub._tag === 'Task'
                      ? startTask(entry, sub)
                      : startChannel(entry, sub)
    }

    return {
        update: (subscriptions) => {
            const next = new Map<string, Subscription<Msg>>()
            const repeats = new Map<string, number>()
            for (const sub of subscriptions) {
                if (sub.keySource === 'explicit') {
                    if (next.has(sub.key)) {
                        const problem = `[subscriptions] duplicate explicit key "${sub.key}": give each subscription its own key.`
                        if (IS_DEV) throw new Error(problem)
                        console.error(`${problem} Only the first runs.`)
                        continue
                    }
                    next.set(sub.key, sub)
                    continue
                }
                // Derived keys: repeats all run, numbered by position among that key.
                const seen = (repeats.get(sub.key) ?? 0) + 1
                repeats.set(sub.key, seen)
                next.set(seen === 1 ? sub.key : `${sub.key}#${seen}`, sub)
            }
            for (const [key, entry] of [...running]) {
                if (!next.has(key)) {
                    running.delete(key)
                    entry.stop()
                }
            }
            for (const [key, sub] of next) {
                const entry = running.get(key)
                if (entry) entry.current = sub
                else start(key, sub)
            }
        },
        stop: () => {
            for (const entry of running.values()) entry.stop()
            running.clear()
        },
        keys: () => [...running.keys()],
    }
}
