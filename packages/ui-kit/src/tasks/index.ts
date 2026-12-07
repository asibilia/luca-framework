import type { BrowserTask, BrowserTaskArgs } from '../logic/browser-tasks.ts'
import type { Result, Tagged } from '../logic/result.ts'

/**
 * `@alecsibilia/ui-kit/tasks` (browser only): what a browser task module
 * (`src/browser-tasks/<name>.task.lazy.ts`) default-exports. The module may
 * use Effect, the DOM, workers and WebAssembly: it is its own client chunk,
 * loaded the first time the task runs, and the Worker build stubs it out.
 */

/**
 * Declares a browser task. `run` gets the input and an `AbortSignal` (a
 * newer run with the same key, or the model going away, aborts it) and
 * returns `ok(value)` or `err(taggedError)`, or a promise of one. A throw
 * reaches the model as `Unexpected`.
 *
 * @example
 * ```ts
 * export default defineBrowserTask({
 *     run: async ({ input, signal }: BrowserTaskArgs<SimInput>) =>
 *         input.gear.length === 0
 *             ? err({ _tag: 'NoGear' })
 *             : ok(await simulate(input.gear, signal)),
 * })
 * ```
 */
export function defineBrowserTask<I, R extends Result<unknown, Tagged>>({
    run,
}: {
    readonly run: (args: BrowserTaskArgs<I>) => R | Promise<R>
}): BrowserTask<I, R> {
    return { _tag: 'BrowserTask', run }
}

export type { BrowserTask, BrowserTaskArgs } from '../logic/browser-tasks.ts'
