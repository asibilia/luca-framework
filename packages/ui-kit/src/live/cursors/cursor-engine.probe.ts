/**
 * `<LiveCursors>` engine probe on Solid's browser build
 * (`bun --conditions=browser <this file>`); `cursor-engine.test.ts` asserts
 * on the JSON it prints. Drives the kit's cursor engine with a manual clock
 * and counts how often each cursor's `transform` and `fill` bindings re-run.
 */
import { createRenderEffect, createRoot, flush } from 'solid-js'

import { createCursorEngine } from './cursor-engine.ts'

import type { Peer, RoomServerFrame } from '../protocol.ts'

let now = 0
const timers: { at: number; fn: () => void; id: number }[] = []
let seq = 0
const deps = {
    now: () => now,
    setTimeout: (fn: () => void, ms: number) => {
        seq += 1
        timers.push({ at: now + ms, fn, id: seq })
        return seq
    },
    clearTimeout: (h: unknown) => {
        const i = timers.findIndex((t) => t.id === h)
        if (i >= 0) timers.splice(i, 1)
    },
}

const advanceTo = (t: number) => {
    for (;;) {
        timers.sort((a, b) => a.at - b.at)
        const next = timers[0]
        if (!next || next.at > t) break
        timers.shift()
        now = next.at
        next.fn()
    }
    now = t
}

const peer = (id: string): Peer => ({
    id,
    name: id.toUpperCase(),
    kind: 'Member',
    hue: 10,
})
const welcome = (cursors: boolean): RoomServerFrame => ({
    t: 'welcome',
    self: 'me',
    room: 'board:x',
    cursors,
    access: 'Reader',
    docs: [],
})
const presence = (ids: readonly string[]): RoomServerFrame => ({
    t: 'presence',
    peers: ids.map(peer),
    tabs: ids.length,
})
const cursors = (
    c: (readonly [string, number, number] | readonly [string])[]
): RoomServerFrame => ({ t: 'cursors', c })

const report = createRoot((dispose) => {
    const out: Record<string, unknown> = {}

    // A room type without cursors: nothing is ever sent.
    const quiet = createCursorEngine(50, deps)
    const quietSent: string[] = []
    quiet.attach((text) => {
        quietSent.push(text)
        return true
    })
    quiet.onFrame(welcome(false))
    quiet.onFrame(presence(['me', 'a']))
    quiet.move(0.5, 10)
    out.sentNoCursorsRoom = quietSent

    const engine = createCursorEngine(50, deps)
    const sent: string[] = []
    engine.attach((text) => {
        sent.push(text)
        return true
    })
    engine.onFrame(welcome(true))
    engine.onFrame(presence(['me']))
    engine.move(0.5, 10)
    out.sentAlone = sent.slice()

    engine.onFrame(presence(['me', 'a', 'b']))
    for (let i = 0; i < 10; i++) {
        advanceTo(i * 5)
        engine.move(0.1 + i * 0.01, 10 + i)
    }
    advanceTo(100)
    out.burst = sent.slice()

    // Receiving: two peers appear, then a frame moves only one of them.
    engine.setWidth(4000)
    engine.onFrame(
        cursors([
            ['a', 2000, 10],
            ['b', 2000, 20],
        ])
    )
    flush()
    const transformRuns: Record<string, number> = { a: 0, b: 0 }
    const fillRuns: Record<string, number> = { a: 0, b: 0 }
    for (const id of engine.ids()) {
        createRenderEffect(
            () => engine.transformOf(id),
            () => {
                transformRuns[id] = (transformRuns[id] ?? 0) + 1
            }
        )
        createRenderEffect(
            () => engine.pointerFillOf(id),
            () => {
                fillRuns[id] = (fillRuns[id] ?? 0) + 1
            }
        )
    }
    flush()
    transformRuns.a = 0
    transformRuns.b = 0
    fillRuns.a = 0
    fillRuns.b = 0
    engine.onFrame(cursors([['a', 1000, 30]]))
    flush()
    out.transformRunsAfterOneMoved = { ...transformRuns }
    out.fillRunsAfterOneMoved = { ...fillRuns }
    out.transformA = engine.transformOf('a')
    out.opacityA = engine.opacityOf('a')
    out.pointerFillA = engine.pointerFillOf('a')
    out.labelFillA = engine.labelFillOf('a')
    out.labelWidthA = engine.labelWidthOf('a')

    // Your own cursor never draws; a peer missing from presence is dropped.
    engine.onFrame(cursors([['me', 5, 5]]))
    engine.onFrame(presence(['me', 'a']))
    flush()
    out.ownCursorIgnored = !engine.ids().includes('me')
    out.idsAfterLeave = engine.ids().slice()

    // Hidden: `l` once, then nothing.
    const before = sent.length
    advanceTo(200)
    engine.setHidden(true)
    out.afterHide = sent.slice(before)
    const hiddenAt = sent.length
    for (let i = 0; i < 5; i++) {
        advanceTo(300 + i * 60)
        engine.move(0.3, 30)
    }
    advanceTo(1000)
    out.whileHidden = sent.slice(hiddenAt)

    // The socket dropped: every cursor goes.
    engine.onStatus('Closed')
    flush()
    out.clearedOnDrop = engine.ids().slice()

    dispose()
    return out
})

process.stdout.write(JSON.stringify(report))
