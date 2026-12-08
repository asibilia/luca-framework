import { isServer } from '@solidjs/web'
import { getOwner, onCleanup } from 'solid-js'

import { navigateTo } from './router.ts'

import type {
    CommandContext,
    CommandHandlers,
    TraceEntry,
} from '../logic/command-types.ts'
import { KIT_COMMAND_TAGS, type KitCommand } from '../logic/kit-commands.ts'
import {
    UNEXPECTED_QUERY_MESSAGE,
    type UnexpectedQueryError,
} from '../logic/query-types.ts'
import { err, ok, type Tagged } from '../logic/result.ts'
import { keptUpload, pickFile, readKeptFile } from '../runtime/browser-files.ts'
import { runBrowserTask } from '../runtime/browser-tasks.ts'
import type { KitScope } from '../runtime/query-scope.ts'

export type {
    CommandContext,
    CommandHandlers,
    TraceEntry,
} from '../logic/command-types.ts'

export function isPlainObject(
    value: unknown
): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false
    }
    const proto = Object.getPrototypeOf(value)
    return proto === Object.prototype || proto === null
}

export function isCommandTuple<Model, Cmd>(
    result: unknown
): result is readonly [Model, readonly Cmd[]] {
    return (
        Array.isArray(result) && result.length === 2 && Array.isArray(result[1])
    )
}

const UNEXPECTED: UnexpectedQueryError = {
    _tag: 'Unexpected',
    message: UNEXPECTED_QUERY_MESSAGE,
}

function requireScope(scope: KitScope | null, what: string): KitScope {
    if (!scope) {
        throw new Error(
            `${what} needs <AppScope> (create the model inside it).`
        )
    }
    return scope
}

/**
 * Invalidations run on a microtask, after the batch that holds the model's
 * own writes has committed (Solid flushes on an earlier-queued microtask).
 * In the same batch, the refetch's pending read would entangle and hold
 * those writes ("Saved", the new version) until the refetch lands.
 */
function invalidateAfterCommit(
    target: KitScope,
    queryId: string,
    inputKey?: string
): void {
    queueMicrotask(() => target.invalidations.invalidate(queryId, inputKey))
}

/** Runs `fn`, logging (never rethrowing) what it throws. */
function logThrown(label: string, fn: () => void): void {
    try {
        fn()
    } catch (error) {
        console.error(`[${label}] error handler threw:`, error)
    }
}

/**
 * Kit-internal async step: runs `work` as a plain promise (never inside a
 * Solid `action`, so the model's own writes commit at once) and hands the
 * outcome to `onDone` / `onError`. If `onDone` throws (a throwing
 * `toMessage`, or an `update` that throws on the result Message), the error
 * is logged and routed to `onError`, so a result never vanishes silently.
 */
function settle<A>(
    label: string,
    work: () => Promise<A> | A,
    onDone: (value: A) => void,
    onError: (error: unknown) => void
): void {
    let pending: Promise<A>
    try {
        pending = Promise.resolve(work())
    } catch (error) {
        pending = Promise.reject(error)
    }
    void pending.then(
        (value) => {
            try {
                onDone(value)
            } catch (error) {
                console.error(`[${label}] result handler threw:`, error)
                logThrown(label, () => onError(error))
            }
        },
        (error: unknown) => logThrown(label, () => onError(error))
    )
}

function browserStorage(): Storage | undefined {
    if (typeof window === 'undefined') return undefined
    try {
        return window.localStorage
    } catch {
        // Storage blocked (sandboxed iframe, privacy settings).
        return undefined
    }
}

function readStorageKeys(
    wanted: readonly string[],
    prefixes: readonly string[] = []
): Record<string, string> {
    const storage = browserStorage()
    const values: Record<string, string> = {}
    if (!storage) return values
    const keys = [...wanted]
    if (prefixes.length > 0) {
        try {
            for (let i = 0; i < storage.length; i += 1) {
                const key = storage.key(i)
                if (key !== null && prefixes.some((p) => key.startsWith(p)))
                    keys.push(key)
            }
        } catch (error) {
            console.error('[StorageRead] listing keys:', error)
        }
    }
    for (const key of keys) {
        try {
            const value = storage.getItem(key)
            if (value !== null) values[key] = value
        } catch (error) {
            console.error(`[StorageRead] ${key}:`, error)
        }
    }
    return values
}

function writeStorageKey(key: string, value: string | null): void {
    const storage = browserStorage()
    if (!storage) return
    try {
        if (value === null) storage.removeItem(key)
        else storage.setItem(key, value)
    } catch (error) {
        // Quota exceeded / blocked: the model keeps its state; nothing persists.
        console.error(`[StorageWrite] ${key}:`, error)
    }
}

/** Called straight from the click's Command run: no `await` before it. */
function writeClipboardText(text: string): Promise<void> {
    const clipboard =
        typeof navigator === 'undefined' ? undefined : navigator.clipboard
    if (!clipboard) {
        return Promise.reject(new Error('This browser has no clipboard.'))
    }
    return clipboard.writeText(text)
}

function refusalMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error)
}

/** Focuses the part rendered with `data-focus-id={id}`, or warns. */
function focusPart(id: string): void {
    const target = document.querySelector(
        `[data-focus-id=${JSON.stringify(id)}]`
    ) as { focus?: () => void } | null
    if (!target || typeof target.focus !== 'function') {
        console.warn(`[Focus] no part has focusId "${id}".`)
        return
    }
    target.focus()
}

/**
 * The Command runner. Async work runs as plain promises (never inside a
 * Solid `action`), so the model's writes commit immediately: the model's
 * state IS the pending UI. Timers and result Messages are dropped once the
 * owner is disposed; a mutation's invalidation is not.
 */
export function createCommandRunner<Msg, Cmd extends Tagged>(
    handlers: CommandHandlers<Cmd, Msg>,
    send: (msg: Msg) => void,
    scope: KitScope | null
) {
    const timeouts = new Map<string, ReturnType<typeof setTimeout>>()
    // In-flight `RunTask`s by key: a reused key aborts the older run.
    const tasks = new Map<string, AbortController>()
    let disposed = false

    const cancel = (key: string) => {
        const t = timeouts.get(key)
        if (t !== undefined) {
            clearTimeout(t)
            timeouts.delete(key)
        }
    }

    const clearAll = () => {
        disposed = true
        for (const t of timeouts.values()) clearTimeout(t)
        timeouts.clear()
        for (const controller of tasks.values()) controller.abort()
        tasks.clear()
    }

    if (getOwner()) {
        onCleanup(clearAll)
    }

    const sendIfLive = (msg: Msg): void => {
        if (!disposed) send(msg)
    }

    const mutate: CommandContext<Msg>['mutate'] = ({
        mutation,
        input,
        toMessage,
    }) => {
        const label = `mutation:${mutation.id}`
        settle(
            label,
            // No input = no argument (`undefined` is not a JSON argument).
            () =>
                input === undefined
                    ? (mutation.run as () => ReturnType<typeof mutation.run>)()
                    : mutation.run(input),
            (result) => {
                try {
                    // The result Message first: its writes must be queued before the
                    // invalidation microtask (see invalidateAfterCommit).
                    if (!disposed) send(toMessage(result))
                } finally {
                    // The write happened: refetch what it made stale even if this
                    // model is gone or its result handling threw.
                    if (
                        result._tag === 'Ok' &&
                        mutation.invalidates.length > 0
                    ) {
                        const target = requireScope(
                            scope,
                            `Mutation ${mutation.id}`
                        )
                        for (const query of mutation.invalidates) {
                            invalidateAfterCommit(target, query.id)
                        }
                    }
                    // Who is looking changed: live rooms must see the new identity.
                    if (result._tag === 'Ok' && mutation.changesAccess)
                        scope?.viewerChanged()
                }
            },
            (error) => {
                console.error(`[${label}] Unexpected failure:`, error)
                if (!disposed) send(toMessage(err(UNEXPECTED)))
            }
        )
    }

    const ctx: CommandContext<Msg> = {
        send: sendIfLive,
        mutate,
        debounce: ({ key, ms, fn }) => {
            cancel(key)
            if (disposed) return
            timeouts.set(
                key,
                setTimeout(() => {
                    timeouts.delete(key)
                    if (!disposed) fn()
                }, ms)
            )
        },
        cancel,
    }

    const kitHandlers: {
        readonly [K in KitCommand['_tag']]: (
            cmd: Extract<KitCommand, { readonly _tag: K }>
        ) => void
    } = {
        Refetch: (cmd) => {
            invalidateAfterCommit(
                requireScope(scope, 'The Refetch Command'),
                cmd.queryId,
                cmd.inputKey
            )
        },
        StorageRead: (cmd) => {
            if (isServer || typeof window === 'undefined') return
            sendIfLive(cmd.toMessage(readStorageKeys(cmd.keys, cmd.prefixes)))
        },
        StorageWrite: (cmd) => {
            if (isServer) return
            writeStorageKey(cmd.key, cmd.value)
        },
        ScrollToTop: () => {
            if (isServer || typeof window === 'undefined') return
            window.scrollTo({ top: 0, behavior: 'instant' })
        },
        Navigate: (cmd) => {
            if (isServer) return
            navigateTo(cmd)
        },
        WriteClipboard: (cmd) => {
            if (isServer || typeof window === 'undefined') return
            settle(
                'WriteClipboard',
                () => writeClipboardText(cmd.text),
                () => sendIfLive(cmd.toMessage(ok(undefined))),
                (error) =>
                    sendIfLive(
                        cmd.toMessage(
                            err({
                                _tag: 'ClipboardRefused',
                                message: refusalMessage(error),
                            })
                        )
                    )
            )
        },
        Focus: (cmd) => {
            if (isServer || typeof document === 'undefined') return
            // After the batch commits (see invalidateAfterCommit), so a part
            // this same update shows is in the DOM when focus looks for it.
            queueMicrotask(() => {
                if (!disposed) focusPart(cmd.id)
            })
        },
        ReadFile: (cmd) => {
            if (isServer) return
            settle(
                'ReadFile',
                () => readKeptFile(cmd),
                (result) => sendIfLive(cmd.toMessage(result)),
                () => sendIfLive(cmd.toMessage(err({ _tag: 'FileUnreadable' })))
            )
        },
        UploadFile: (cmd) => {
            if (isServer) return
            const checked = keptUpload(cmd)
            if (checked._tag === 'Err') {
                sendIfLive(cmd.toMessage(checked))
                return
            }
            // The `File` as the one argument: Solid sends it as one-file form data.
            mutate({
                mutation: cmd.mutation,
                input: checked.value,
                toMessage: cmd.toMessage,
            })
        },
        OpenFilePicker: (cmd) => {
            if (isServer || typeof document === 'undefined') return
            pickFile({
                accept: cmd.accept,
                onPick: (file) => sendIfLive(cmd.toMessage(file)),
            })
        },
        ApplyTheme: (cmd) => {
            if (isServer || typeof document === 'undefined') return
            const html = document.documentElement
            if (cmd.theme === 'auto') html.removeAttribute('data-theme')
            else html.setAttribute('data-theme', cmd.theme)
        },
        RunTask: (cmd) => {
            if (isServer) return
            tasks.get(cmd.key)?.abort()
            const controller = new AbortController()
            tasks.set(cmd.key, controller)
            const label = `task:${cmd.task.name}`
            settle(
                label,
                () =>
                    runBrowserTask({
                        task: cmd.task,
                        input: cmd.input,
                        signal: controller.signal,
                    }),
                (result) => {
                    if (tasks.get(cmd.key) === controller) tasks.delete(cmd.key)
                    // An aborted run (a newer key, or the model went away) sends nothing.
                    if (controller.signal.aborted || disposed) return
                    send(cmd.toMessage(result))
                },
                (error) => console.error(`[${label}] result handler:`, error)
            )
        },
    }

    const run = (commands: readonly Cmd[]) => {
        for (const cmd of commands) {
            if (disposed) break
            if (KIT_COMMAND_TAGS.has(cmd._tag)) {
                const runKit = kitHandlers[cmd._tag as KitCommand['_tag']] as (
                    c: KitCommand
                ) => void
                runKit(cmd as unknown as KitCommand)
                continue
            }
            const handler = (handlers as Record<string, unknown>)[cmd._tag] as
                | ((c: Cmd, context: CommandContext<Msg>) => void)
                | undefined
            if (!handler) {
                throw new Error(`Unhandled command: ${String(cmd._tag)}`)
            }
            handler(cmd, ctx)
        }
    }

    return { run, clearAll }
}
