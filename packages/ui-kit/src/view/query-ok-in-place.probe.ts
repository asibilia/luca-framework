/**
 * `<Query ok>` in-place update probe on the browser build of Solid
 * (`bun --conditions=browser <this file>`); `query-ok-in-place.test.ts`
 * asserts on the JSON it prints. Drives kit's `renderOkBranch` (the success
 * branch `<Query>` renders) with a signal standing in for the async result.
 *
 * `node` stands in for DOM created once per `ok` run; `binding` for a text
 * binding (`{stats.queueDepth}`) that must update on its own.
 */
import { createMemo, createRoot, createSignal, flush } from 'solid-js'

import { renderOkBranch } from './query-ok.ts'

import type { Result } from '../logic/result.ts'

interface Stats {
    readonly id: string
    readonly queueDepth: number
    readonly sampledAt: string
    readonly workers: ReadonlyArray<{
        readonly id: number
        readonly load: number
    }>
}

interface Rendered {
    readonly node: object
    readonly binding: () => string
}

const stats = (
    id: string,
    queueDepth: number,
    sampledAt: string,
    load: number
): Stats => ({
    id,
    queueDepth,
    sampledAt,
    workers: [{ id: 1, load }],
})

function flatten(out: unknown): Rendered[] {
    let value = out
    while (typeof value === 'function') value = (value as () => unknown)()
    if (Array.isArray(value)) return value.flatMap(flatten)
    return value ? [value as Rendered] : []
}

const report = createRoot((dispose) => {
    const [result, setResult] = createSignal<
        Result<Stats | number, { readonly _tag: 'Down' }>
    >({
        _tag: 'Ok',
        value: stats('sim', 7, '10:00:00', 1),
    })
    const set = (next: Result<Stats | number, { readonly _tag: 'Down' }>) =>
        setResult(() => next)

    let okRuns = 0
    const bindingRuns: string[] = []
    const out = renderOkBranch(
        result,
        (value) => {
            okRuns += 1
            if (typeof value === 'number') {
                return { node: {}, binding: () => String(value) } as never
            }
            const view = value as Stats
            const binding = createMemo(() => {
                const text = `${view.queueDepth}@${view.sampledAt}/${view.workers[0]?.load}`
                bindingRuns.push(text)
                return text
            })
            return { node: {}, binding } as never
        },
        { isPending: () => false }
    )

    const current = (): Rendered => {
        const rendered = flatten(out)
        if (rendered.length !== 1)
            throw new Error(`expected one branch, got ${rendered.length}`)
        return rendered[0]!
    }

    const first = current()
    const firstText = first.binding()

    // Same-shape refetch (telemetry Refresh): new object, same id.
    set({ _tag: 'Ok', value: stats('sim', 9, '10:00:05', 2) })
    flush()
    const refetched = current()
    const refetchedText = refetched.binding()
    const okRunsAfterRefetch = okRuns

    // Root record with a different id (another entity) still updates in place.
    set({ _tag: 'Ok', value: stats('other', 3, '10:00:09', 4) })
    flush()
    const swapped = current()
    const swappedText = swapped.binding()

    // Err then Ok again: the success view unmounts and mounts anew.
    set({ _tag: 'Err', error: { _tag: 'Down' } })
    flush()
    const duringErr = flatten(out).length
    set({ _tag: 'Ok', value: stats('sim', 1, '10:01:00', 5) })
    flush()
    const remounted = current()

    // Non-record values cannot be viewed in place: ok re-runs per value.
    set({ _tag: 'Ok', value: 41 })
    flush()
    const primitiveA = current()
    set({ _tag: 'Ok', value: 42 })
    flush()
    const primitiveB = current()

    dispose()
    return {
        firstText,
        refetchedText,
        swappedText,
        sameNodeAfterRefetch: first.node === refetched.node,
        sameNodeAfterIdSwap: first.node === swapped.node,
        okRunsAfterRefetch,
        duringErr,
        newNodeAfterErrOk: remounted.node !== first.node,
        primitive: [primitiveA.binding(), primitiveB.binding()],
        newNodePerPrimitive: primitiveA.node !== primitiveB.node,
        okRuns,
        bindingRuns,
    }
})

console.log(JSON.stringify(report))
