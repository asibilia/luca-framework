import { join } from 'node:path'

import { describe, expect, it } from 'bun:test'

import { createCommandRunner } from './command-runner.ts'

import {
    channel,
    createMutationRegistry,
    createQueryRegistry,
    err,
    every,
    ok,
    type ResultValue,
} from '../logic/index.ts'
import { createKitScope } from '../runtime/query-scope.ts'
import {
    createSubscriptionRunner,
    jitteredDelay,
    RECONNECT_MAX_MS,
    RECONNECT_MIN_MS,
    STABLE_OPEN_MS,
    type SocketLike,
} from '../runtime/subscription-runner.ts'

/**
 * The kit's Command runner commits the model's writes immediately (no Solid
 * `action` around async work). Runs command-runner-commits.probe.ts (beside this file)
 * under the browser build of Solid.
 */
describe('command runner (Solid client build)', () => {
    it('commits a busy write before the call resolves, an unrelated send at once, and runs init Commands once after settling', () => {
        const proc = Bun.spawnSync(
            [
                'bun',
                '--conditions=browser',
                join(import.meta.dir, 'command-runner-commits.probe.ts'),
            ],
            {
                cwd: join(import.meta.dir, '..', '..'),
                stdout: 'pipe',
                stderr: 'pipe',
            }
        )
        expect(new TextDecoder().decode(proc.stderr)).toBe('')
        expect(proc.exitCode).toBe(0)
        expect(JSON.parse(new TextDecoder().decode(proc.stdout))).toEqual({
            busyWhileInFlight: 'Saving',
            unrelatedWhileInFlight: 'typed during the call',
            stillBusy: 'Saving',
            afterResolve: 'Saved',
            initBeforeSettle: 'Initial',
            initAfterSettle: 'Started by init command',
            initRuns: '1',
            holdWarnings: 0,
        })
    })
})

describe('clipboard and focus Commands: public surface', () => {
    it('/logic exports writeClipboard and focus', async () => {
        const logic: Record<string, unknown> = await import('../logic/index.ts')
        expect(typeof logic.writeClipboard).toBe('function')
        expect(typeof logic.focus).toBe('function')
    })

    it('kit controls and Heading take a focusId rendered as data-focus-id', async () => {
        const dir = join(import.meta.dir, '..', 'ui', 'components')
        const controls = await Bun.file(join(dir, 'controls.tsx')).text()
        const text = await Bun.file(join(dir, 'text.tsx')).text()
        const bodyOf = (source: string, name: string) => {
            const after = source.split(`export function ${name}(`)[1] ?? ''
            return after.split(/\nexport function /)[0] ?? ''
        }
        const parts: Array<[string, string]> = [
            ['Button', controls],
            ['TextArea', controls],
            ['TextInput', controls],
            ['SubmitButton', controls],
            ['Heading', text],
        ]
        for (const [name, source] of parts) {
            const body = bodyOf(source, name)
            expect(body).toContain('readonly focusId?: string')
            expect(body).toContain('data-focus-id={props.focusId}')
        }
    })
})

describe('clipboard and focus Commands (Solid client build)', () => {
    const proc = Bun.spawnSync(
        [
            'bun',
            '--conditions=browser',
            join(
                import.meta.dir,
                '..',
                '..',
                'testing',
                'clipboard-focus.probe.ts'
            ),
        ],
        {
            cwd: join(import.meta.dir, '..', '..'),
            stdout: 'pipe',
            stderr: 'pipe',
        }
    )
    const out = JSON.parse(new TextDecoder().decode(proc.stdout) || '{}') as {
        written: string[]
        clips: Array<{
            _tag: string
            error?: { _tag: string }
        }>
        focused: string[]
        warnings: string[]
    }

    it('writeClipboard delivers Ok on success and a tagged Err when the browser refuses', () => {
        expect(proc.exitCode).toBe(0)
        expect(out.written).toEqual(['hello'])
        expect(out.clips).toHaveLength(2)
        expect(out.clips[0]!._tag).toBe('Ok')
        expect(out.clips[1]!._tag).toBe('Err')
        expect(typeof out.clips[1]!.error?._tag).toBe('string')
    })

    it('focus({ id }) moves focus to the part with that focusId', () => {
        expect(out.focused).toEqual(['name-field'])
    })

    it('focus({ id }) with no matching part does nothing and warns with the id', () => {
        expect(out.focused).not.toContain('missing-part')
        expect(out.warnings.some((w) => w.includes('missing-part'))).toBe(true)
    })
})

/** A fake socket + manual timers so the runner is tested without a browser. */
function fakeDeps() {
    const sockets: Array<SocketLike & { url: string; closed: boolean }> = []
    const intervals = new Map<number, () => void>()
    const timeouts = new Map<number, () => void>()
    let next = 1
    return {
        sockets,
        intervals,
        timeouts,
        deps: {
            openSocket: (url: string) => {
                const socket = {
                    url,
                    closed: false,
                    onopen: null,
                    onmessage: null,
                    onclose: null,
                    onerror: null,
                    close() {
                        socket.closed = true
                    },
                } as SocketLike & { url: string; closed: boolean }
                sockets.push(socket)
                return socket
            },
            setInterval: (fn: () => void) => {
                const id = next++
                intervals.set(id, fn)
                return id
            },
            clearInterval: (id: unknown) => void intervals.delete(id as number),
            setTimeout: (fn: () => void) => {
                const id = next++
                timeouts.set(id, fn)
                return id
            },
            clearTimeout: (id: unknown) => void timeouts.delete(id as number),
            now: () => 42,
        },
    }
}

describe('subscription runner (model subscriptions)', () => {
    it('survives a Message sent while a subscription starts (re-entrant diff)', () => {
        const f = fakeDeps()
        const subs = [
            channel<string, unknown, string>({
                url: '/ws',
                decode: (raw) => raw,
                toMessage: (v) => v,
                frames: 'text',
                onStatus: (s) => s,
            }),
        ]
        // Like createModel: every Message re-diffs the list.
        const runner: ReturnType<typeof createSubscriptionRunner<unknown>> =
            createSubscriptionRunner<unknown>({
                send: () => runner.update(subs),
                deps: f.deps,
            })
        runner.update(subs)
        expect(f.sockets.length).toBe(1)
        expect(runner.keys()).toEqual(['channel:/ws'])
    })

    it('starts, keeps, swaps mappers and stops subscriptions by key', () => {
        const sent: unknown[] = []
        const f = fakeDeps()
        const runner = createSubscriptionRunner<unknown>({
            send: (m) => sent.push(m),
            deps: f.deps,
        })

        runner.update([
            every({ ms: 1000, toMessage: (now) => ({ tick: now, v: 1 }) }),
        ])
        expect(runner.keys()).toEqual(['every:1000'])
        ;[...f.intervals.values()][0]!()
        expect(sent).toEqual([{ tick: 42, v: 1 }])

        // Same key: kept running (no new timer), newest mapper used
        runner.update([
            every({ ms: 1000, toMessage: (now) => ({ tick: now, v: 2 }) }),
        ])
        expect(f.intervals.size).toBe(1)
        ;[...f.intervals.values()][0]!()
        expect(sent.at(-1)).toEqual({ tick: 42, v: 2 })

        // Removed from the list: stopped (pause = state without the subscription)
        runner.update([])
        expect(f.intervals.size).toBe(0)
        expect(runner.keys()).toEqual([])
    })

    it('opens a channel, decodes frames, reports status, reconnects after close, and closes on stop', () => {
        const sent: unknown[] = []
        const f = fakeDeps()
        const runner = createSubscriptionRunner<unknown>({
            send: (m) => sent.push(m),
            deps: f.deps,
        })
        const sub = channel<number, unknown>({
            url: '/live/feed',
            decode: (raw: unknown) =>
                typeof raw === 'object' && raw !== null && 'n' in raw
                    ? (raw as { n: number }).n
                    : undefined,
            toMessage: (n) => ({ pushed: n }),
            onStatus: (status) => ({ status }),
        })
        runner.update([sub])
        expect(f.sockets.length).toBe(1)
        expect(f.sockets[0]!.url).toBe('/live/feed')
        f.sockets[0]!.onopen?.({})
        f.sockets[0]!.onmessage?.({ data: JSON.stringify({ n: 7 }) })
        f.sockets[0]!.onmessage?.({ data: 'pong' })
        expect(sent).toEqual([
            { status: 'Connecting' },
            { status: 'Open' },
            { pushed: 7 },
        ])

        f.sockets[0]!.onclose?.({})
        expect(sent.at(-1)).toEqual({ status: 'Closed' })
        expect(f.timeouts.size).toBe(1)
        ;[...f.timeouts.values()][0]!()
        expect(f.sockets.length).toBe(2)

        runner.stop()
        expect(f.sockets[1]!.closed).toBe(true)
        // A close after stop sends nothing and does not reconnect
        const before = sent.length
        f.sockets[1]!.onclose?.({})
        expect(sent.length).toBe(before)
    })
})

describe('command runner: mutation results', () => {
    const flushMicrotasks = async () => {
        for (let i = 0; i < 5; i += 1) await Promise.resolve()
    }

    function setup(
        toMessage: (result: unknown) => unknown,
        send: (msg: unknown) => void = () => {}
    ) {
        let resolveRun: (value: unknown) => void = () => {}
        const query = createQueryRegistry({
            id: 'probe',
            queries: {
                plan: async (_id: string) => ok({}),
            },
        }).plan
        const mutations = createMutationRegistry({
            id: 'probe',
            mutations: {
                save: {
                    run: (_input: void) =>
                        new Promise<ResultValue<string, never>>(
                            (r) => (resolveRun = r as typeof resolveRun)
                        ),
                    invalidates: [query],
                },
            },
        })
        const scope = createKitScope()
        const invalidated: string[] = []
        scope.invalidations.subscribe((id) => invalidated.push(id))
        const runner = createCommandRunner<unknown, { readonly _tag: 'Save' }>(
            {
                Save: (_cmd, ctx) =>
                    ctx.mutate({
                        mutation: mutations.save,
                        input: undefined,
                        toMessage: toMessage as never,
                    }),
            },
            send,
            scope
        )
        return { runner, invalidated, resolve: (v: unknown) => resolveRun(v) }
    }

    it('still invalidates after Ok when the model was disposed mid-write; only the result Message is dropped', async () => {
        const sent: unknown[] = []
        const s = setup(
            (r) => ({ _tag: 'Saved', r }),
            (m) => sent.push(m)
        )
        s.runner.run([{ _tag: 'Save' }])
        s.runner.clearAll() // component unmounted while the write is in flight
        s.resolve(ok('v2'))
        await flushMicrotasks()
        expect(sent).toEqual([])
        expect(s.invalidated).toEqual(['probe/plan'])
    })

    it('routes a throwing toMessage to the error path (logged), and still invalidates', async () => {
        const errors: unknown[] = []
        const originalError = console.error
        console.error = (...args: unknown[]) => void errors.push(args[0])
        try {
            const sent: unknown[] = []
            const s = setup(
                (r) => {
                    if ((r as { _tag: string })._tag === 'Ok')
                        throw new Error('bad mapper')
                    return { _tag: 'Failed', r }
                },
                (m) => sent.push(m)
            )
            s.runner.run([{ _tag: 'Save' }])
            s.resolve(ok('v2'))
            await flushMicrotasks()
            expect(sent).toEqual([
                {
                    _tag: 'Failed',
                    r: err({
                        _tag: 'Unexpected',
                        message: 'Something went wrong.',
                    }),
                },
            ])
            expect(s.invalidated).toEqual(['probe/plan'])
            expect(
                errors.some((e) => String(e).includes('result handler threw'))
            ).toBe(true)
        } finally {
            console.error = originalError
        }
    })

    it('routes a throwing update (send) on the result Message to the error path', async () => {
        const originalError = console.error
        console.error = () => {}
        try {
            const sent: unknown[] = []
            const s = setup(
                (r) => r,
                (m) => {
                    if ((m as { _tag: string })._tag === 'Ok')
                        throw new Error('update threw')
                    sent.push(m)
                }
            )
            s.runner.run([{ _tag: 'Save' }])
            s.resolve(ok('v2'))
            await flushMicrotasks()
            expect(sent).toEqual([
                err({ _tag: 'Unexpected', message: 'Something went wrong.' }),
            ])
            expect(s.invalidated).toEqual(['probe/plan'])
        } finally {
            console.error = originalError
        }
    })
})

describe('subscription keys', () => {
    it('runs two every({ ms: 1000 }) with different Messages (derived keys numbered by position)', () => {
        const sent: unknown[] = []
        const f = fakeDeps()
        const runner = createSubscriptionRunner<unknown>({
            send: (m) => sent.push(m),
            deps: f.deps,
        })
        runner.update([
            every({ ms: 1000, toMessage: () => 'A' }),
            every({ ms: 1000, toMessage: () => 'B' }),
        ])
        expect(runner.keys()).toEqual(['every:1000', 'every:1000#2'])
        expect(f.intervals.size).toBe(2)
        for (const tick of f.intervals.values()) tick()
        expect(sent).toEqual(['A', 'B'])
    })

    it('includes the URL in an explicit channel key, so a new URL reconnects', () => {
        const f = fakeDeps()
        const runner = createSubscriptionRunner<unknown>({
            send: () => {},
            deps: f.deps,
        })
        const feed = (url: string) =>
            channel<unknown, unknown>({
                url,
                decode: (raw) => raw,
                toMessage: (v) => v,
                key: 'feed',
            })
        runner.update([feed('/live/a')])
        expect(runner.keys()).toEqual(['channel:/live/a:feed'])
        runner.update([feed('/live/b')])
        expect(f.sockets.map((s) => [s.url, s.closed])).toEqual([
            ['/live/a', true],
            ['/live/b', false],
        ])
    })

    it('throws on duplicate explicit keys in development', () => {
        const f = fakeDeps()
        const runner = createSubscriptionRunner<unknown>({
            send: () => {},
            deps: f.deps,
        })
        expect(() =>
            runner.update([
                every({ ms: 1000, toMessage: () => 1, key: 'clock' }),
                every({ ms: 1000, toMessage: () => 2, key: 'clock' }),
            ])
        ).toThrow(/duplicate explicit key "every:1000:clock"/)
    })
})

describe('channel reconnect backoff (fake timers)', () => {
    /** Timers with real delays on a fake clock. */
    function clockDeps(random: () => number) {
        let now = 0
        let next = 1
        const timers = new Map<number, { at: number; fn: () => void }>()
        const sockets: Array<SocketLike & { url: string }> = []
        const delays: number[] = []
        const advance = (ms: number) => {
            const until = now + ms
            for (;;) {
                const due = [...timers.entries()]
                    .filter(([, t]) => t.at <= until)
                    .sort((a, b) => a[1].at - b[1].at)[0]
                if (!due) break
                timers.delete(due[0])
                now = due[1].at
                due[1].fn()
            }
            now = until
        }
        const deps = {
            openSocket: (url: string) => {
                const socket = {
                    url,
                    onopen: null,
                    onmessage: null,
                    onclose: null,
                    onerror: null,
                    close() {},
                } as SocketLike & { url: string }
                sockets.push(socket)
                return socket
            },
            setInterval: () => 0,
            clearInterval: () => {},
            setTimeout: (fn: () => void, ms: number) => {
                const id = next++
                timers.set(id, { at: now + ms, fn })
                if (ms !== STABLE_OPEN_MS) delays.push(ms)
                return id
            },
            clearTimeout: (id: unknown) => void timers.delete(id as number),
            now: () => now,
            random,
        }
        return { deps, sockets, delays, advance }
    }

    const sub = channel<unknown, unknown>({
        url: '/live/feed',
        decode: (raw) => raw,
        toMessage: (v) => v,
    })

    it('keeps backing off when the server accepts and closes at once (no reset on a brief open)', () => {
        const c = clockDeps(() => 1) // max jitter: delay = full step
        const runner = createSubscriptionRunner<unknown>({
            send: () => {},
            deps: c.deps,
        })
        runner.update([sub])
        for (let i = 0; i < 7; i += 1) {
            const socket = c.sockets.at(-1)!
            socket.onopen?.({})
            c.advance(50) // open for 50 ms, then closed by the server
            socket.onclose?.({})
            c.advance(RECONNECT_MAX_MS)
        }
        expect(c.delays).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000])
        runner.stop()
    })

    it('resets the backoff only after the socket stayed open STABLE_OPEN_MS', () => {
        const c = clockDeps(() => 1)
        const runner = createSubscriptionRunner<unknown>({
            send: () => {},
            deps: c.deps,
        })
        runner.update([sub])
        for (let i = 0; i < 3; i += 1) {
            c.sockets.at(-1)!.onclose?.({})
            c.advance(RECONNECT_MAX_MS)
        }
        expect(c.delays).toEqual([1000, 2000, 4000])
        const stable = c.sockets.at(-1)!
        stable.onopen?.({})
        c.advance(STABLE_OPEN_MS)
        stable.onclose?.({})
        expect(c.delays.at(-1)).toBe(RECONNECT_MIN_MS)
        runner.stop()
    })

    it('jitters each wait between half and all of the step', () => {
        expect(jitteredDelay({ step: 8000, random: 0 })).toBe(4000)
        expect(jitteredDelay({ step: 8000, random: 0.5 })).toBe(6000)
        expect(
            jitteredDelay({ step: 8000, random: 0.999 })
        ).toBeLessThanOrEqual(8000)
        const c = clockDeps(() => 0)
        const runner = createSubscriptionRunner<unknown>({
            send: () => {},
            deps: c.deps,
        })
        runner.update([sub])
        c.sockets.at(-1)!.onclose?.({})
        c.advance(RECONNECT_MAX_MS)
        c.sockets.at(-1)!.onclose?.({})
        expect(c.delays).toEqual([500, 1000])
        runner.stop()
    })
})
