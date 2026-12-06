import { isServer } from '@solidjs/web'
import {
    createSignal,
    createStore,
    getOwner,
    onSettled,
    reconcile,
    snapshot,
    untrack,
    type Accessor,
} from 'solid-js'

import { useKitScope } from './app-scope.ts'
import {
    createCommandRunner,
    isCommandTuple,
    isPlainObject,
    type CommandHandlers,
    type TraceEntry,
} from './command-runner.ts'
import { subscribeUrlChanges } from './router.ts'

import { type KitCommand } from '../logic/kit-commands.ts'
import { messageForOutcome, type Listens } from '../logic/listen.ts'
import { type Tagged } from '../logic/result.ts'
import type { Subscription } from '../logic/subscriptions.ts'
import type { KitScope } from '../runtime/query-scope.ts'
import {
    browserRunnerDeps,
    createSubscriptionRunner,
    type SubscriptionRunner,
} from '../runtime/subscription-runner.ts'

export type {
    CommandContext,
    CommandHandlers,
    TraceEntry,
} from './command-runner.ts'

/**
 * When a model's client-only work starts (listens, `urlChanged`,
 * subscriptions, init Commands). `work` may return a cleanup.
 *
 * - Component models (`createModel` in a component): after the owner's
 *   hydration settles (`onSettled`). `onSettled` is called on both sides,
 *   since it allocates a hydration id; the work itself is client-only.
 * - Page models (`usePageModel`): after every island root on the page has
 *   hydrated (`KitScope.page`), never on the server. They live outside
 *   every island root, so no owner's `onSettled` can say that.
 */
export type ModelStarter = (work: () => (() => void) | void) => void

/** Kit-internal: the component starter (see `ModelStarter`). */
export const componentStarter: ModelStarter = (work) => {
    onSettled(() => {
        if (isServer) return
        return work()
    })
}

/**
 * Kit-internal: the page-model starter (see `ModelStarter`). With `life`,
 * the cleanup `work` returns is kept (`life.stops`) so disposing the page
 * model (a client navigation) stops its listens and subscriptions, and
 * work for a model disposed before its page hydrated never starts.
 */
export function pageStarter(
    scope: KitScope,
    life?: { readonly stops: Array<() => void>; readonly alive: () => boolean }
): ModelStarter {
    return (work) => {
        if (isServer) return
        scope.page.afterHydration(() => {
            if (life && !life.alive()) return
            const stop = work()
            if (typeof stop === 'function') life?.stops.push(stop)
        })
    }
}

/**
 * Subscribes a model to query outcomes declared with `listen(...)` (Way 2).
 * Client only, and only once the model starts (see `ModelStarter`), so SSR
 * output and the hydration pass are never affected by listener Messages. The channel
 * replays the latest outcome per query on subscribe, which may flip the model
 * once right after hydration (e.g. a query that already failed). Outcomes are
 * keyed by query id + input, so registries and inputs never cross-talk. Scoped to the
 * nearest `<AppScope>` (one per request / page), never module-global.
 */
function wireListens<Msg>(
    scope: KitScope | null,
    listens: Listens<Msg> | readonly Listens<Msg>[],
    send: (msg: Msg) => void,
    start: ModelStarter
): void {
    if (!scope) {
        throw new Error(
            'createModel({ listens }) must be called inside <AppScope> (wrap the app root).'
        )
    }
    start(() =>
        scope.outcomes.subscribe((event) => {
            const msg = messageForOutcome({ listens, event })
            if (msg !== undefined) send(msg)
        })
    )
}

/**
 * Feeds URL changes (Back / Forward, `Navigate`) into the model as a Message. Client only,
 * once the model starts, so SSR and the hydration pass never see it.
 */
function wireUrlChanges<Msg>(
    urlChanged: (url: string) => Msg,
    send: (msg: Msg) => void,
    start: ModelStarter
): void {
    start(() => subscribeUrlChanges((url) => send(urlChanged(url))))
}

/**
 * Starts a model's `subscriptions` once the model starts (client only) and
 * returns the function `send` calls after every Message to re-diff them.
 */
function wireSubscriptions<Model, Msg>(
    subscriptions: (model: Model) => readonly Subscription<Msg>[],
    current: () => Model,
    send: (msg: Msg) => void,
    start: ModelStarter,
    scope: KitScope | null
): () => void {
    let runner: SubscriptionRunner<Msg> | undefined
    start(() => {
        const started = createSubscriptionRunner({
            send,
            deps: browserRunnerDeps(scope ? scope.rooms : undefined),
        })
        runner = started
        started.update(subscriptions(current()))
        return () => {
            runner = undefined
            started.stop()
        }
    })
    return () => runner?.update(subscriptions(current()))
}

/**
 * Runs a model's init Commands once, in the browser, once the model starts
 * (registered after listens and subscriptions, so those are live when the
 * first result Message arrives). Never on the server: SSR output and the
 * hydration pass see only the initial model.
 */
function wireInitCommands(runInit: () => void, start: ModelStarter): void {
    if (start === componentStarter && !getOwner()) {
        if (!isServer) runInit()
        return
    }
    // Component models: `onSettled` on both sides (it allocates a hydration
    // id); the work is client-only. Skipping the call on the server shifts
    // every id after it.
    start(() => {
        runInit()
    })
}

/** An initial model, optionally with Commands to run at start (Elm `init`). */
export type { InitResult } from '../logic/command-types.ts'
import type { InitResult } from '../logic/command-types.ts'

interface CommonOptions<Model, Msg> {
    /** Query outcomes -> Messages, declared with `listen(...)` in the `.model.ts`. */
    readonly listens?: Listens<Msg> | readonly Listens<Msg>[]
    /**
     * URL changes -> a Message (route models): Back / Forward and every
     * `Navigate` kit Command, with the new path + query. Client only.
     */
    readonly urlChanged?: (url: string) => Msg
    /**
     * Timers / channels the model wants right now, as data from its state
     * (`every`, `channel`). Started after hydration (client only), re-diffed
     * after every Message by key, stopped on disposal. Pausing = returning
     * a list without it.
     */
    readonly subscriptions?: (model: Model) => readonly Subscription<Msg>[]
}

/** App Command handlers; optional when every Command is a kit Command (`Refetch`). */
type CommandsOption<Cmd extends Tagged, Msg> = [
    Exclude<Cmd, KitCommand>,
] extends [never]
    ? { readonly commands?: CommandHandlers<Cmd, Msg> }
    : { readonly commands: CommandHandlers<Cmd, Msg> }

/** Command-less model (e.g. enums, modals, toggles). */
export function createModel<Model, Msg>(
    options: CommonOptions<Model, Msg> & {
        /** Initial model, or a thunk read once untracked (seed it from props / a `<Query>` view). */
        readonly init: Model | (() => Model)
        readonly update: (model: Model, msg: Msg) => Model
        readonly onTrace?: (entry: TraceEntry<Msg, never>) => void
    }
): readonly [state: Accessor<Model>, send: (msg: Msg) => void]

/** Command-returning model (Elm / Foldkit state machine). */
export function createModel<Model, Msg, Cmd extends Tagged>(
    options: CommonOptions<Model, Msg> &
        CommandsOption<Cmd, Msg> & {
            /**
             * Initial model, `[model, commands]`, or a thunk returning either (read
             * once, untracked). Init Commands (Elm / Foldkit `init`) run once in
             * the browser after hydration settles, never on the server: the SSR
             * HTML and the hydration pass always see the plain initial model, and
             * whatever the Commands produce arrives as Messages afterwards.
             */
            readonly init:
                | InitResult<Model, Cmd>
                | (() => InitResult<Model, Cmd>)
            readonly update: (
                model: Model,
                msg: Msg
            ) => readonly [Model, readonly Cmd[]]
            readonly onTrace?: (entry: TraceEntry<Msg, Cmd>) => void
        }
): readonly [state: Accessor<Model>, send: (msg: Msg) => void]

export function createModel<Model, Msg, Cmd extends Tagged = Tagged>(
    options: AnyModelOptions<Model, Msg, Cmd>
): readonly [state: Accessor<Model>, send: (msg: Msg) => void] {
    return createModelIn(options, useKitScope(), componentStarter)
}

/** The untyped options bag every model shape shares (kit-internal). */
export type AnyModelOptions<Model, Msg, Cmd extends Tagged> = CommonOptions<
    Model,
    Msg
> & {
    readonly init: InitResult<Model, Cmd> | (() => InitResult<Model, Cmd>)
    readonly update: (
        model: Model,
        msg: Msg
    ) => Model | readonly [Model, readonly Cmd[]]
    readonly commands?: CommandHandlers<Cmd, Msg>
    readonly onTrace?: (entry: any) => void
}

/**
 * Kit-internal: `createModel` with an explicit scope and starter. Page
 * models (`usePageModel`) are created in a detached root (no context), so
 * they pass the page's scope and the page starter.
 */
export function createModelIn<Model, Msg, Cmd extends Tagged = Tagged>(
    options: AnyModelOptions<Model, Msg, Cmd>,
    scope: KitScope | null,
    start: ModelStarter
): readonly [state: Accessor<Model>, send: (msg: Msg) => void] {
    // A thunk is the intentional one-time capture of reactive inputs (props,
    // a `<Query>` ok view), so it runs untracked. Either way `init` may embed
    // live store views: snapshot to plain data so the model never aliases a
    // store that changes without a Message, and `structuredClone` can copy it.
    const initOut: InitResult<Model, Cmd> =
        typeof options.init === 'function'
            ? untrack(options.init as () => InitResult<Model, Cmd>)
            : options.init
    const [initial, initCommands]: readonly [Model, readonly Cmd[]] =
        isCommandTuple<Model, Cmd>(initOut) ? initOut : [initOut as Model, []]
    let latest: Model = snapshot(initial)

    let state: Accessor<Model>
    let write: (next: Model) => void

    if (isPlainObject(latest)) {
        const [store, setStore] = createStore<Record<string, unknown>>(
            structuredClone(latest) as Record<string, unknown>
        )
        state = () => store as unknown as Model
        write = (next) => {
            setStore(reconcile(next as Record<string, unknown>))
        }
    } else {
        // Solid's createSignal overloads key on `Function`: a model is never one.
        // oxlint-disable-next-line typescript/no-unsafe-function-type
        const [sig, setSig] = createSignal(latest as Exclude<Model, Function>)
        state = sig as Accessor<Model>
        write = (next) => {
            // oxlint-disable-next-line typescript/no-unsafe-function-type
            setSig(() => next as Exclude<Model, Function>)
        }
    }

    let resubscribe: () => void = () => {}

    const send = (msg: Msg): void => {
        const out = options.update(latest, msg)
        const [next, cmds] = isCommandTuple<Model, Cmd>(out)
            ? out
            : [out as Model, []]
        latest = next
        write(next)
        options.onTrace?.({ message: msg, commands: cmds, at: Date.now() })
        resubscribe()
        runner.run(cmds)
    }

    const runner = createCommandRunner<Msg, Cmd>(
        options.commands ?? ({} as CommandHandlers<Cmd, Msg>),
        send,
        scope
    )

    if (options.listens) {
        wireListens(scope, options.listens, send, start)
    }

    if (options.urlChanged) {
        wireUrlChanges(options.urlChanged, send, start)
    }

    if (options.subscriptions) {
        resubscribe = wireSubscriptions(
            options.subscriptions,
            () => latest,
            send,
            start,
            scope
        )
    }

    if (initCommands.length > 0) {
        wireInitCommands(() => runner.run(initCommands), start)
    }

    return [state, send] as const
}
