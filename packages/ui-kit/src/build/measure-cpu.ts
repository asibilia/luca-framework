/**
 * Measures the Worker's CPU per request on local workerd, from V8 CPU
 * profiles taken over `wrangler dev`'s inspector.
 *
 * workerd's sampler only ticks while the isolate runs, so the samples
 * that aren't `(idle)` / `(program)`, times the sampling interval, are
 * the request's JS + GC CPU time. (Summing the profile's time deltas
 * instead charges async waits, the demo's `Effect.sleep`s and D1 calls,
 * to the last frame, overstating CPU by ~100x; `ps` on the workerd
 * processes also counts workerd's HTTP and local D1 work.)
 *
 * Two modes (build first):
 *
 * - Warm: `ui-kit measure-cpu [path] [count]` (defaults `/` and 20)
 *   against a running `ui-kit preview` (`ORIGIN`, default
 *   `http://127.0.0.1:5401`; `INSPECTOR`, default `http://127.0.0.1:5402`).
 *   Prints the first request and the median / p90 / max of the rest.
 * - Cold: `ui-kit measure-cpu --cold [runs] [path]` (defaults 5 and `/`)
 *   starts its own `wrangler dev` (port 5403, inspector 5404; override with
 *   `COLD_PORT` / `COLD_INSPECTOR_PORT`) `runs` times, profiles the first
 *   request after each start, then a second one for contrast, and stops it.
 *
 * Local workerd is not the edge: read the numbers as an estimate, not as
 * the billed figure.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { relative } from 'node:path'

import { loadResources } from './app-modules.ts'

import {
    wranglerBin,
    writeLocalConfig,
    LOCAL_STATE_DIR,
} from '../vite/local-config.ts'
import { spawnFailure } from '../vite/node-bin.ts'

const INTERVAL_US = 100

interface Profile {
    readonly nodes: readonly {
        readonly id: number
        readonly callFrame: { readonly functionName: string }
    }[]
    readonly samples: readonly number[]
}

/** JS + GC milliseconds in one profile. */
function cpuMs(profile: Profile): number {
    const names = new Map(
        profile.nodes.map((n) => [n.id, n.callFrame.functionName])
    )
    const busy = profile.samples.filter((id) => {
        const name = names.get(id)
        return name !== '(idle)' && name !== '(program)'
    }).length
    return (busy * INTERVAL_US) / 1000
}

/** A CDP session on the Worker's isolate. */
interface Inspector {
    send<T>(method: string, params?: Record<string, unknown>): Promise<T>
    close(): void
}

async function connectInspector(inspector: string): Promise<Inspector> {
    const [target] = (await (await fetch(`${inspector}/json`)).json()) as {
        webSocketDebuggerUrl: string
    }[]
    if (!target) throw new Error(`no inspector target at ${inspector}`)
    const socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((ok, fail) => {
        socket.addEventListener('open', ok, { once: true })
        socket.addEventListener('error', fail, { once: true })
    })
    let nextId = 1
    const waiting = new Map<number, (result: unknown) => void>()
    socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as {
            id?: number
            result?: unknown
        }
        if (message.id !== undefined) waiting.get(message.id)?.(message.result)
    })
    const session: Inspector = {
        send<T>(method: string, params: Record<string, unknown> = {}) {
            const id = nextId++
            socket.send(JSON.stringify({ id, method, params }))
            return new Promise<T>((ok) =>
                waiting.set(id, ok as (result: unknown) => void)
            )
        },
        close: () => socket.close(),
    }
    await session.send('Profiler.enable')
    await session.send('Profiler.setSamplingInterval', {
        interval: INTERVAL_US,
    })
    return session
}

/** CPU ms of each of `count` sequential requests to `origin + path`, whole stream read. */
async function profileRequests(
    session: Inspector,
    origin: string,
    path: string,
    count: number
): Promise<number[]> {
    const results: number[] = []
    for (let i = 0; i < count; i += 1) {
        await session.send('Profiler.start')
        const response = await fetch(`${origin}${path}`, {
            headers: { accept: 'text/html' },
        })
        await response.text() // the whole stream: every boundary rendered
        const { profile } = await session.send<{ profile: Profile }>(
            'Profiler.stop'
        )
        results.push(cpuMs(profile))
    }
    return results
}

function percentile(sorted: readonly number[], p: number): number {
    return (
        sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0
    )
}

const ms = (value: number | undefined) => `${(value ?? 0).toFixed(1)} ms`

async function warm(path: string, count: number): Promise<void> {
    const inspector = process.env.INSPECTOR ?? 'http://127.0.0.1:5402'
    const origin = process.env.ORIGIN ?? 'http://127.0.0.1:5401'
    const session = await connectInspector(inspector).catch(
        (error: unknown) => {
            throw new Error(`${String(error)}: run \`ui-kit preview\` first`)
        }
    )
    const results = await profileRequests(session, origin, path, count)
    session.close()
    const sorted = results.slice(1).toSorted((a, b) => a - b)
    console.log(`${path}: first request ${ms(results[0])} CPU`)
    console.log(
        `${path}: next ${sorted.length}: median ${ms(percentile(sorted, 0.5))}, p90 ${ms(percentile(sorted, 0.9))}, max ${ms(sorted.at(-1))}`
    )
}

/** Polls until `url` answers (any status), or fails after `timeoutMs`. */
async function waitFor(url: string, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
        try {
            await fetch(url)
            return
        } catch {
            await Bun.sleep(200)
        }
    }
    throw new Error(`${url} did not come up in ${timeoutMs} ms`)
}

/** Stops wrangler and its workerd (their own process group). */
async function stop(child: ChildProcess): Promise<void> {
    if (child.pid === undefined || child.exitCode !== null) return
    const exited = new Promise((ok) => child.once('exit', ok))
    try {
        process.kill(-child.pid, 'SIGTERM')
    } catch {
        child.kill('SIGTERM')
    }
    await Promise.race([exited, Bun.sleep(5000)])
    if (child.exitCode === null) {
        try {
            process.kill(-child.pid, 'SIGKILL')
        } catch {
            // Already gone.
        }
    }
}

async function cold(appDir: string, runs: number, path: string): Promise<void> {
    const local = writeLocalConfig({
        appDir,
        resources: await loadResources(appDir),
    })
    const bin = wranglerBin(appDir)
    const port = Number(process.env.COLD_PORT ?? 5403)
    const inspectorPort = Number(process.env.COLD_INSPECTOR_PORT ?? 5404)
    const origin = `http://127.0.0.1:${port}`
    const inspector = `http://127.0.0.1:${inspectorPort}`
    const firsts: number[] = []
    const seconds: number[] = []
    for (let run = 1; run <= runs; run += 1) {
        const child = spawn(
            bin,
            [
                'dev',
                '-c',
                relative(appDir, local.wranglerPath),
                '--persist-to',
                LOCAL_STATE_DIR,
                '--ip',
                '127.0.0.1',
                '--port',
                String(port),
                '--inspector-port',
                String(inspectorPort),
            ],
            {
                cwd: appDir,
                detached: true,
                stdio: 'ignore',
                env: {
                    ...process.env,
                    CI: '1',
                    WRANGLER_SEND_METRICS: 'false',
                },
            }
        )
        child.on('error', (error) =>
            console.error(`ui-kit measure-cpu: ${spawnFailure({ bin, error })}`)
        )
        try {
            // The inspector answers once workerd has loaded the Worker; no
            // request reaches the Worker before the profiled one.
            await waitFor(`${inspector}/json`, 30_000)
            const session = await connectInspector(inspector)
            const [first, second] = await profileRequests(
                session,
                origin,
                path,
                2
            )
            session.close()
            firsts.push(first ?? 0)
            seconds.push(second ?? 0)
            console.log(
                `run ${run}/${runs}: first request ${ms(first)}, second ${ms(second)}`
            )
        } finally {
            await stop(child)
        }
    }
    const sorted = firsts.toSorted((a, b) => a - b)
    const secondSorted = seconds.toSorted((a, b) => a - b)
    console.log(
        `${path} cold, ${runs} restarts: first request median ${ms(percentile(sorted, 0.5))}, min ${ms(sorted[0])}, max ${ms(sorted.at(-1))}; second request median ${ms(percentile(secondSorted, 0.5))}`
    )
}

/** `ui-kit measure-cpu [path] [count]` or `ui-kit measure-cpu --cold [runs] [path]`. */
export async function measureCpu({
    appDir,
    args,
}: {
    readonly appDir: string
    readonly args: readonly string[]
}): Promise<void> {
    if (args[0] === '--cold') {
        await cold(appDir, Number(args[1] ?? 5), args[2] ?? '/')
    } else {
        await warm(args[0] ?? '/', Number(args[1] ?? 20))
    }
}
