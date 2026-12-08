import type { UnexpectedQueryError } from './query-types.ts'
import type { Err, Ok, Result, Tagged } from './result.ts'

/**
 * Browser tasks: heavy, app-specific, browser-only work (a WASM sim, a
 * third-party script) in `src/browser-tasks/<name>.task.lazy.ts` files,
 * listed in one `src/browser-tasks.ts` table. Pure data here: the table
 * holds `import()` thunks only, so models, commands and page models import
 * it, and it renders on the server without loading any task. A task module
 * default-exports `defineBrowserTask(...)` (`@alecsibilia/ui-kit/tasks`,
 * browser only); its input, result and error types flow from the module to
 * `runTask` the way island props flow from `load`.
 */

/**
 * What a task's `run` gets: its input, a signal aborted when the run is
 * cancelled, and `progress(value)` to report progress (a `task`
 * subscription coalesces it; a `runTask` run ignores it).
 */
export interface BrowserTaskArgs<I, P = unknown> {
    readonly input: I
    readonly signal: AbortSignal
    readonly progress: (value: P) => void
}

/** A task module's default export (`defineBrowserTask` from `/tasks`). */
export interface BrowserTask<
    I,
    R extends Result<unknown, Tagged>,
    P = unknown,
> {
    readonly _tag: 'BrowserTask'
    readonly run: (args: BrowserTaskArgs<I, P>) => R | Promise<R>
}

/** A task module, as its `load` thunk resolves it. */
export interface BrowserTaskModule<
    I,
    R extends Result<unknown, Tagged>,
    P = unknown,
> {
    readonly default: BrowserTask<I, R, P>
}

/** A worker a task starts (the kit writes its CSP from this). */
export interface BrowserTaskWorker {
    /** The worker compiles WebAssembly (`'wasm-unsafe-eval'`). */
    readonly wasm: boolean
}

/** One table entry as written in `defineBrowserTasks({...})`. */
export interface BrowserTaskSpec<
    I = any,
    R extends Result<unknown, Tagged> = any,
    P = any,
> {
    readonly load: () => Promise<BrowserTaskModule<I, R, P>>
    readonly workers?: Readonly<Record<string, BrowserTaskWorker>>
    /**
     * `'document'`: the task runs at most once per document; later runs get
     * its result, even after a client navigation swaps the page. A task that
     * loads a third-party script registers its page hook on `window`'s
     * `kit:page-load` event, so the script reaches each new page.
     */
    readonly once?: 'document'
}

/** A table entry with its name: what `runTask({ task })` takes. */
export type BrowserTaskDef<
    I = any,
    R extends Result<unknown, Tagged> = any,
    P = any,
> = BrowserTaskSpec<I, R, P> & { readonly name: string }

/** The table `defineBrowserTasks` returns. */
export type BrowserTaskTable<T extends Record<string, BrowserTaskSpec>> = {
    readonly [K in keyof T]: T[K] & { readonly name: K & string }
}

/**
 * The kit error a task delivers when its chunk can't load (most often an
 * old tab after a deploy removed the chunk). Offer a reload.
 */
export interface TaskUnavailable {
    readonly _tag: 'TaskUnavailable'
    readonly message: string
}

/** The `TaskUnavailable` error value. */
export const TaskUnavailable: TaskUnavailable = {
    _tag: 'TaskUnavailable',
    message: 'This part of the page was updated. Reload to use it.',
}

/** The `Ok` value of a task's result. */
export type TaskValueOf<R> = R extends Ok<infer T> ? T : never

/** The task's own tagged errors. */
export type TaskErrorOf<R> = R extends Err<infer E> ? E : never

/** What `toMessage` receives: the task's result, `Unexpected` (it threw) or `TaskUnavailable`. */
export type TaskResult<R> = Result<
    TaskValueOf<R>,
    TaskErrorOf<R> | UnexpectedQueryError | TaskUnavailable
>

/**
 * Runs a browser task once (no app handler) and sends `toMessage(result)`.
 * A newer `RunTask` with the same `key` aborts this one, which then sends
 * nothing; so does the model going away.
 */
export interface RunTaskCommand<Msg> {
    readonly _tag: 'RunTask'
    readonly task: BrowserTaskDef
    readonly input: unknown
    readonly key: string
    readonly toMessage: (result: Result<any, any>) => Msg
}

/**
 * Declares the app's browser task table (`src/browser-tasks.ts`). Every
 * `load` is a thunk, so each task is its own client chunk, loaded the first
 * time it runs, and the Worker build replaces it with a stub.
 *
 * @example
 * ```ts
 * export const browserTasks = defineBrowserTasks({
 *     armorySim: {
 *         load: () => import('./browser-tasks/armory-sim.task.lazy.ts'),
 *         workers: { armorySim: { wasm: true } },
 *     },
 *     wowheadTooltips: {
 *         load: () => import('./browser-tasks/wowhead-tooltips.task.lazy.ts'),
 *         once: 'document',
 *     },
 * })
 * ```
 */
export function defineBrowserTasks<
    const T extends Record<string, BrowserTaskSpec>,
>(specs: T): BrowserTaskTable<T> {
    const table: Record<string, BrowserTaskDef> = {}
    for (const [name, spec] of Object.entries(specs)) {
        table[name] = { ...spec, name }
    }
    return table as BrowserTaskTable<T>
}

/**
 * The `RunTask` Command: runs `task` with `input` and sends
 * `toMessage(result)`. Reusing `key` aborts the older run. Keys are shared
 * across all of a model's `RunTask`s, whatever the task: give each task its
 * own key to run two side by side. (The `task(...)` subscription's key is
 * per task.)
 *
 * @example
 * ```ts
 * SimRequested: () => [
 *     { ...model, sim: 'Running' },
 *     [runTask({ task: browserTasks.armorySim, input: { gear: model.gear }, key: 'sim', toMessage: simFinished })],
 * ]
 * ```
 */
export function runTask<I, R extends Result<unknown, Tagged>, Msg>({
    task,
    input,
    key,
    toMessage,
}: {
    readonly task: BrowserTaskDef<I, R>
    readonly input: I
    readonly key: string
    readonly toMessage: (result: TaskResult<R>) => Msg
}): RunTaskCommand<Msg> {
    return { _tag: 'RunTask', task, input, key, toMessage }
}

/**
 * A long-running browser task as a subscription (kit-internal shape; build
 * it with `task(...)`). It runs while its key is in the list.
 */
export interface TaskSubscription<Msg> {
    readonly _tag: 'Task'
    readonly key: string
    readonly keySource: 'explicit'
    readonly task: BrowserTaskDef
    readonly input: unknown
    readonly onProgress?: (value: any) => Msg
    readonly toMessage: (result: Result<any, any>) => Msg
}

/**
 * The `task` subscription: runs a long browser task (a sim) while it is in
 * the model's subscription list, keyed by a run id. Leaving the list aborts
 * the run (its workers shut down on the signal) and a changed `key` stops
 * the old run before the new one starts; a stopped run delivers nothing.
 * Progress is coalesced to the newest value, at most one Message per
 * animation frame and ten a second, and the newest value always arrives
 * before `toMessage(result)`. Input, progress and result must be
 * structured-clonable.
 *
 * @example
 * ```ts
 * subscriptions: (model) =>
 *     model.sim._tag === 'Running'
 *         ? [task({ task: browserTasks.armorySim, input: model.sim.input, key: model.sim.runId, onProgress: simProgressed, toMessage: simFinished })]
 *         : [],
 * ```
 */
export function task<
    I,
    R extends Result<unknown, Tagged>,
    P,
    Msg,
    ProgressMsg = never,
>({
    task: def,
    input,
    key,
    onProgress,
    toMessage,
}: {
    readonly task: BrowserTaskDef<I, R, P>
    readonly input: I
    readonly key: string
    readonly onProgress?: (value: P) => ProgressMsg
    readonly toMessage: (result: TaskResult<R>) => Msg
}): TaskSubscription<Msg | ProgressMsg> {
    return {
        _tag: 'Task',
        key: `task:${def.name}:${key}`,
        keySource: 'explicit',
        task: def,
        input,
        onProgress,
        toMessage,
    }
}
