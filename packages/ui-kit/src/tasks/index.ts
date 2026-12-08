import type { BrowserTask, BrowserTaskArgs } from '../logic/browser-tasks.ts'
import type { Result, Tagged } from '../logic/result.ts'

/**
 * `@alecsibilia/ui-kit/tasks` (browser only): what a browser task module
 * (`src/browser-tasks/<name>.task.lazy.ts`) default-exports. The module may
 * use Effect, the DOM, workers and WebAssembly: it is its own client chunk,
 * loaded the first time the task runs, and the Worker build stubs it out.
 */

/**
 * Declares a browser task. `run` gets the input, an `AbortSignal` (a newer
 * run with the same key, or the model going away, aborts it: terminate the
 * task's workers on it) and `progress(value)` (a `task` subscription sends
 * the newest value as a Message), and returns `ok(value)` or
 * `err(taggedError)`, or a promise of one. A throw reaches the model as
 * `Unexpected`.
 *
 * A task that loads a third-party script is a `once: 'document'` table
 * entry: it sets the script's config here (never an inline script) and
 * registers its page hook with `window.addEventListener('kit:page-load',
 * ...)`, since later runs, after a client navigation too, return the first
 * run's result without calling `run`.
 *
 * @example
 * ```ts
 * export default defineBrowserTask({
 *     run: async ({ input, signal, progress }: BrowserTaskArgs<SimInput, number>) =>
 *         input.gear.length === 0
 *             ? err({ _tag: 'NoGear' })
 *             : ok(await simulate(input.gear, signal, progress)),
 * })
 * ```
 */
export function defineBrowserTask<
    I,
    R extends Result<unknown, Tagged>,
    P = unknown,
>({
    run,
}: {
    readonly run: (args: BrowserTaskArgs<I, P>) => R | Promise<R>
}): BrowserTask<I, R, P> {
    return { _tag: 'BrowserTask', run }
}

export type { BrowserTask, BrowserTaskArgs } from '../logic/browser-tasks.ts'
