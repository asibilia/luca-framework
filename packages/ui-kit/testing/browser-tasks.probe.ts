/**
 * Browser task probe on the browser build of Solid
 * (`bun --conditions=browser <this file>`);
 * `src/logic/browser-tasks.test.ts` asserts on the JSON it prints.
 *
 * Drives the kit's Command runner directly with `runTask` Commands over a
 * small browser task table whose `load` thunks return task modules made
 * with `defineBrowserTask`:
 * 1. a task's Ok, its own tagged error, and a throw (as `Unexpected`);
 * 2. a second `runTask` with the same `key` aborts the first, which
 *    delivers nothing;
 * 3. a task chunk that fails to load delivers `TaskUnavailable`;
 * 4. a `once: 'document'` task runs once for two runners.
 */
import {
    defineBrowserTasks,
    err,
    ok,
    runTask,
    type KitCommand,
    type ResultValue,
    type TaskUnavailable,
    type UnexpectedQueryError,
} from '../src/logic/index.ts'
import { defineBrowserTask } from '../src/tasks/index.ts'
import { createCommandRunner } from '../src/view/command-runner.ts'

type SimFailed = { readonly _tag: 'SimFailed'; readonly reason: string }
type SimInput = { readonly n: number }

const settle = async () => {
    for (let i = 0; i < 10; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 0))
    }
}

let slowRelease: Array<() => void> = []
const slowSignals: AbortSignal[] = []
let onceRuns = 0

const tasks = defineBrowserTasks({
    double: {
        load: async () => ({
            default: defineBrowserTask({
                run: async ({ input }: { readonly input: SimInput }) =>
                    input.n < 0
                        ? err<SimFailed>({
                              _tag: 'SimFailed',
                              reason: 'negative gear',
                          })
                        : ok({ total: input.n * 2 }),
            }),
        }),
        workers: { double: { wasm: true } },
    },
    broken: {
        load: async () => ({
            default: defineBrowserTask({
                run: async (_args: { readonly input: SimInput }) => {
                    throw new Error('the sim crashed')
                },
            }),
        }),
    },
    slow: {
        load: async () => ({
            default: defineBrowserTask({
                run: ({
                    input,
                    signal,
                }: {
                    readonly input: SimInput
                    readonly signal: AbortSignal
                }) => {
                    slowSignals.push(signal)
                    return new Promise<ResultValue<number, SimFailed>>(
                        (resolve) =>
                            slowRelease.push(() => resolve(ok(input.n)))
                    )
                },
            }),
        }),
    },
    gone: {
        load: () =>
            Promise.reject(
                new TypeError(
                    'Failed to fetch dynamically imported module: /assets/gone.task.lazy-abc.js'
                )
            ),
    },
    tooltips: {
        load: async () => ({
            default: defineBrowserTask({
                run: async (_args: { readonly input: SimInput }) => {
                    onceRuns += 1
                    return ok('tips ready')
                },
            }),
        }),
        once: 'document',
    },
})

/** Never called: the result and error types come from the task module. */
export const typeChecks = () =>
    runTask({
        task: tasks.double,
        input: { n: 1 },
        key: 'typed',
        toMessage: (
            result: ResultValue<
                { readonly total: number },
                SimFailed | UnexpectedQueryError | TaskUnavailable
            >
        ) => result,
    })

type Delivered = { readonly label: string; readonly result: unknown }
const delivered: Delivered[] = []
const send = (msg: Delivered) => void delivered.push(msg)
// Two runners: two models (islands) in the same document.
const runner = createCommandRunner<Delivered, KitCommand>({}, send, null)
const otherRunner = createCommandRunner<Delivered, KitCommand>({}, send, null)
const take = (): Delivered[] => delivered.splice(0, delivered.length)

const out: Record<string, unknown> = {}

out.table = {
    doubleWorkers: tasks.double.workers,
    tooltipsOnce: tasks.tooltips.once,
}

runner.run([
    runTask({
        task: tasks.double,
        input: { n: 3 },
        key: 'ok',
        toMessage: (result) => ({ label: 'ok', result }),
    }),
    runTask({
        task: tasks.double,
        input: { n: -1 },
        key: 'tagged',
        toMessage: (result) => ({ label: 'tagged', result }),
    }),
    runTask({
        task: tasks.broken,
        input: { n: 1 },
        key: 'thrown',
        toMessage: (result) => ({ label: 'thrown', result }),
    }),
])
await settle()
out.results = take().sort((a, b) => a.label.localeCompare(b.label))

runner.run([
    runTask({
        task: tasks.slow,
        input: { n: 1 },
        key: 'sim',
        toMessage: (result) => ({ label: 'first', result }),
    }),
])
await settle()
runner.run([
    runTask({
        task: tasks.slow,
        input: { n: 2 },
        key: 'sim',
        toMessage: (result) => ({ label: 'second', result }),
    }),
])
await settle()
for (const release of slowRelease) release()
slowRelease = []
await settle()
out.reusedKey = {
    delivered: take(),
    firstAborted: slowSignals[0]?.aborted ?? 'no signal',
    secondAborted: slowSignals[1]?.aborted ?? 'no signal',
}

runner.run([
    runTask({
        task: tasks.gone,
        input: { n: 1 },
        key: 'gone',
        toMessage: (result) => ({ label: 'gone', result }),
    }),
])
await settle()
const [gone] = take()
const goneResult = gone?.result
out.unavailable = {
    tag:
        typeof goneResult === 'object' && goneResult !== null
            ? Reflect.get(goneResult, '_tag')
            : 'nothing delivered',
    errorTag:
        typeof goneResult === 'object' && goneResult !== null
            ? Reflect.get(Reflect.get(goneResult, 'error') ?? {}, '_tag')
            : 'nothing delivered',
}

runner.run([
    runTask({
        task: tasks.tooltips,
        input: { n: 1 },
        key: 'tips-a',
        toMessage: (result) => ({ label: 'a', result }),
    }),
])
await settle()
otherRunner.run([
    runTask({
        task: tasks.tooltips,
        input: { n: 1 },
        key: 'tips-b',
        toMessage: (result) => ({ label: 'b', result }),
    }),
])
await settle()
out.once = {
    runs: onceRuns,
    delivered: take().sort((a, b) => a.label.localeCompare(b.label)),
}

runner.clearAll()
otherRunner.clearAll()
console.log(JSON.stringify(out))
