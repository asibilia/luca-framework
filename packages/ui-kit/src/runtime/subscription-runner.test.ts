import { describe, expect, it } from 'bun:test'

import {
    createSubscriptionRunner,
    type SubscriptionRunnerDeps as RunnerDeps,
} from './subscription-runner.ts'

import {
    defineBrowserTasks,
    ok,
    type ResultValue as Result,
    task,
} from '../logic/index.ts'
import { defineBrowserTask } from '../tasks/index.ts'

/**
 * The `task({ task, input, key, onProgress, toMessage })` subscription,
 * driven through `createSubscriptionRunner` directly with a fake animation
 * frame and clock. A task's `run` gets `{ input, signal, progress }`;
 * `progress(value)` reports progress (coalesced by the runner).
 */

type Sent = { readonly kind: string; readonly value: unknown }

const settle = async () => {
    for (let i = 0; i < 10; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 0))
    }
}

/** Fake timers and a manual animation frame; `frame(ms)` advances the clock then runs queued frames. */
function fakeDeps() {
    let nowMs = 0
    let frames: Array<() => void> = []
    const base: RunnerDeps = {
        openSocket: () => {
            throw new Error('no sockets in this test')
        },
        setInterval: () => 0,
        clearInterval: () => {},
        setTimeout: () => 0,
        clearTimeout: () => {},
        now: () => nowMs,
    }
    const deps = {
        ...base,
        requestFrame: (fn: () => void) => {
            frames.push(fn)
            return frames.length
        },
        cancelFrame: () => {
            frames = []
        },
    } as RunnerDeps
    return {
        deps,
        frame: (advanceMs: number) => {
            nowMs += advanceMs
            const queued = frames
            frames = []
            for (const fn of queued) fn()
        },
    }
}

interface Control {
    readonly log: string[]
    readonly signals: AbortSignal[]
    progressFns: Array<(value: number) => void>
    releases: Array<() => void>
    terminated: number
}

interface RunArgs {
    readonly input: { readonly n: number }
    readonly signal: AbortSignal
    readonly progress: (value: number) => void
}

type Outcome = Result<number, { readonly _tag: 'Failed' }>

function makeTable(control: Control) {
    return defineBrowserTasks({
        sim: {
            load: async () => ({
                default: defineBrowserTask({
                    run: ({ input, signal, progress }: RunArgs) => {
                        control.log.push(`start:${input.n}`)
                        control.signals.push(signal)
                        control.progressFns.push(progress)
                        // The task's own worker: shut down when the run is aborted.
                        signal.addEventListener('abort', () => {
                            control.log.push(`abort:${input.n}`)
                            control.terminated += 1
                        })
                        return new Promise<Outcome>((resolve) => {
                            control.releases.push(() => resolve(ok(input.n)))
                        })
                    },
                }),
            }),
            workers: { sim: { wasm: false } },
        },
    })
}

function setup() {
    const control: Control = {
        log: [],
        signals: [],
        progressFns: [],
        releases: [],
        terminated: 0,
    }
    const table = makeTable(control)
    const sent: Sent[] = []
    const { deps, frame } = fakeDeps()
    const runner = createSubscriptionRunner<Sent>({
        send: (m) => sent.push(m),
        deps,
    })
    const sub = (n: number, key = `run-${n}`) =>
        task({
            task: table.sim,
            input: { n },
            key,
            onProgress: (value) => ({ kind: 'progress', value }),
            toMessage: (result) => ({ kind: 'result', value: result }),
        })
    return { control, sent, runner, frame, sub }
}

describe('task({ task, input, key, onProgress, toMessage }) subscription', () => {
    it('/logic exports task, which builds a subscription carrying its key', () => {
        expect(typeof task).toBe('function')
        const { sub } = setup()
        const first = sub(1, 'alpha')
        const second = sub(1, 'beta')
        expect(first.key).toContain('alpha')
        expect(first.key).not.toBe(second.key)
    })

    it('removing the subscription aborts the run, terminates its workers and delivers nothing', async () => {
        const { control, sent, runner, sub } = setup()
        runner.update([sub(1)])
        await settle()
        expect(control.log).toEqual(['start:1'])
        expect(control.signals[0]?.aborted).toBe(false)
        runner.update([])
        expect(control.signals[0]?.aborted).toBe(true)
        expect(control.terminated).toBe(1)
        for (const release of control.releases) release()
        await settle()
        expect(sent).toEqual([])
        expect(runner.keys()).toEqual([])
    })

    it('stopping the runner aborts a running task', async () => {
        const { control, runner, sub } = setup()
        runner.update([sub(1)])
        await settle()
        runner.stop()
        expect(control.signals[0]?.aborted).toBe(true)
        expect(control.terminated).toBe(1)
    })

    it('changing the key aborts the old run before the new one starts, and the old run delivers nothing', async () => {
        const { control, sent, runner, sub } = setup()
        runner.update([sub(1, 'run-a')])
        await settle()
        runner.update([sub(2, 'run-b')])
        await settle()
        expect(control.log).toEqual(['start:1', 'abort:1', 'start:2'])
        for (const release of control.releases) release()
        await settle()
        const expected = [{ kind: 'result', value: { _tag: 'Ok', value: 2 } }]
        expect(sent).toEqual(expected)
    })

    it('keeps a run going when the same key is still in the list', async () => {
        const { control, runner, sub } = setup()
        runner.update([sub(1, 'same')])
        await settle()
        runner.update([sub(1, 'same')])
        await settle()
        expect(control.log).toEqual(['start:1'])
        expect(control.signals[0]?.aborted).toBe(false)
        runner.stop()
    })

    it('coalesces progress to the newest value: one Message per frame, and at most ten a second', async () => {
        const { control, sent, runner, frame, sub } = setup()
        runner.update([sub(1)])
        await settle()
        const progress = control.progressFns[0]
        if (!progress) throw new Error('the task did not start')
        // A burst between frames: nothing is sent until a frame, then only the newest.
        for (let i = 1; i <= 50; i += 1) progress(i)
        expect(sent).toEqual([])
        frame(16)
        expect(sent).toEqual([{ kind: 'progress', value: 50 }])
        // One second of 16 ms frames, a new value every frame.
        const before = sent.length
        let value = 100
        for (let ms = 16; ms <= 1000; ms += 16) {
            progress((value += 1))
            frame(16)
        }
        const inSecond = sent.length - before
        expect(inSecond).toBeGreaterThan(1)
        expect(inSecond).toBeLessThanOrEqual(10)
        const values = sent.map((m) => Number(m.value))
        const ascending = [...values].sort((a, b) => a - b)
        expect(values).toEqual(ascending)
        runner.stop()
    })

    it('a stopped run sends no progress, whether removed or restarted', async () => {
        const { control, sent, runner, frame, sub } = setup()
        runner.update([sub(1, 'run-a')])
        await settle()
        const first = control.progressFns[0]
        if (!first) throw new Error('the task did not start')
        first(5)
        runner.update([])
        first(6)
        frame(200)
        frame(200)
        expect(sent).toEqual([])
        runner.update([sub(2, 'run-b')])
        await settle()
        const second = control.progressFns[1]
        if (!second) throw new Error('the second task did not start')
        second(8)
        runner.update([sub(3, 'run-c')])
        await settle()
        second(9)
        first(10)
        frame(200)
        frame(200)
        expect(sent).toEqual([])
        runner.stop()
    })

    it('a run stopped by its own flushed progress Message delivers no result', async () => {
        const control: Control = {
            log: [],
            signals: [],
            progressFns: [],
            releases: [],
            terminated: 0,
        }
        const table = makeTable(control)
        const sent: Sent[] = []
        const { deps } = fakeDeps()
        const runner: ReturnType<typeof createSubscriptionRunner<Sent>> =
            createSubscriptionRunner<Sent>({
                send: (m) => {
                    sent.push(m)
                    if (m.kind === 'progress') runner.update([])
                },
                deps,
            })
        runner.update([
            task({
                task: table.sim,
                input: { n: 1 },
                key: 'run-a',
                onProgress: (value) => ({ kind: 'progress', value }),
                toMessage: (result) => ({ kind: 'result', value: result }),
            }),
        ])
        await settle()
        const progress = control.progressFns[0]
        if (!progress) throw new Error('the task did not start')
        progress(3)
        for (const release of control.releases) release()
        await settle()
        expect(sent).toEqual([{ kind: 'progress', value: 3 }])
        expect(control.signals[0]?.aborted).toBe(true)
        runner.stop()
    })

    it('delivers the newest progress value before the result Message', async () => {
        const { control, sent, runner, sub } = setup()
        runner.update([sub(7)])
        await settle()
        const progress = control.progressFns[0]
        if (!progress) throw new Error('the task did not start')
        progress(3)
        progress(4)
        // No frame has run: the pending value is flushed ahead of the result.
        for (const release of control.releases) release()
        await settle()
        const expected = [
            { kind: 'progress', value: 4 },
            { kind: 'result', value: { _tag: 'Ok', value: 7 } },
        ]
        expect(sent).toEqual(expected)
    })
})
