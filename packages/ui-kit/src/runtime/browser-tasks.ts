import { TaskUnavailable, type BrowserTaskDef } from '../logic/browser-tasks.ts'
import {
    UNEXPECTED_QUERY_MESSAGE,
    type UnexpectedQueryError,
} from '../logic/query-types.ts'
import { err, type Result, type Tagged } from '../logic/result.ts'

/**
 * Runs one browser task in the browser (the `RunTask` kit Command and the
 * `task` subscription): loads
 * its chunk, runs its default export, and settles with a `Result`, never a
 * rejection. A chunk that fails to load is `TaskUnavailable`; a throw is
 * `Unexpected` (logged).
 *
 * A `once: 'document'` task runs at most once per document: later runs
 * share the first run's result. It gets a signal no caller aborts (its work
 * belongs to the page, not one model); a failed run is forgotten, so a later
 * run tries again.
 */

const UNEXPECTED: UnexpectedQueryError = {
    _tag: 'Unexpected',
    message: UNEXPECTED_QUERY_MESSAGE,
}

type AnyResult = Result<unknown, Tagged>

const onceRuns = new WeakMap<object, Promise<AnyResult>>()

const ignoreProgress = (): void => {}

async function runOnce({
    task,
    input,
    signal,
    progress,
}: {
    readonly task: BrowserTaskDef
    readonly input: unknown
    readonly signal: AbortSignal
    readonly progress: (value: unknown) => void
}): Promise<AnyResult> {
    let module: Awaited<ReturnType<BrowserTaskDef['load']>>
    try {
        module = await task.load()
    } catch (error) {
        console.error(`[task:${task.name}] the chunk did not load:`, error)
        return err(TaskUnavailable)
    }
    try {
        return await module.default.run({ input, signal, progress })
    } catch (error) {
        console.error(`[task:${task.name}] Unexpected failure:`, error)
        return err(UNEXPECTED)
    }
}

export function runBrowserTask({
    task,
    input,
    signal,
    progress = ignoreProgress,
}: {
    readonly task: BrowserTaskDef
    readonly input: unknown
    readonly signal: AbortSignal
    /** Where the task's `progress(value)` goes (the `task` subscription); ignored by default. */
    readonly progress?: (value: unknown) => void
}): Promise<AnyResult> {
    if (task.once !== 'document')
        return runOnce({ task, input, signal, progress })
    const shared = onceRuns.get(task)
    if (shared) return shared
    const run = runOnce({
        task,
        input,
        signal: new AbortController().signal,
        progress: ignoreProgress,
    })
    onceRuns.set(task, run)
    void run.then((result) => {
        if (result._tag === 'Err' && onceRuns.get(task) === run) {
            onceRuns.delete(task)
        }
    })
    return run
}
