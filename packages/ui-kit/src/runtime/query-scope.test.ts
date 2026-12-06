import { describe, expect, it } from 'bun:test'

import {
    createKitScope,
    createQueryCache,
    createQueryInvalidations,
    createQueryOutcomeChannel,
    type QueryOutcomeEvent,
} from './query-scope.ts'

import { listen, messageForOutcome, refetch } from '../logic/index.ts'

const flushMicrotasks = () => new Promise<void>((r) => queueMicrotask(r))

describe('query dedupe cache (Way 1 shared reads)', () => {
    it('runs once for concurrent holders of a key and refetches after every holder released', async () => {
        const cache = createQueryCache()
        let runs = 0
        const run = () => {
            runs += 1
            return Promise.resolve(runs)
        }

        const a = cache.acquire('character:"x"@', run)
        const b = cache.acquire('character:"x"@', run)
        expect(runs).toBe(1)
        expect(a.value).toBe(b.value)

        a.release()
        b.release()
        // Released and re-acquired in the same tick (e.g. <Errored> reset): reused
        const c = cache.acquire('character:"x"@', run)
        expect(runs).toBe(1)
        c.release()
        await flushMicrotasks()
        expect(cache.size()).toBe(0)

        cache.acquire('character:"x"@', run)
        expect(runs).toBe(2)
    })

    it('keys by input and revision, and evict forces a fresh run', () => {
        const cache = createQueryCache()
        let runs = 0
        const run = () => ++runs
        cache.acquire('character:"x"@1', run)
        cache.acquire('character:"y"@1', run)
        cache.acquire('character:"x"@2', run)
        expect(runs).toBe(3)
        cache.evict('character:"x"@1')
        cache.acquire('character:"x"@1', run)
        expect(runs).toBe(4)
    })

    it('is never shared between scopes (one per SSR request / page)', () => {
        const one = createKitScope()
        const two = createKitScope()
        let runs = 0
        one.queries.acquire('k', () => ++runs)
        two.queries.acquire('k', () => ++runs)
        expect(runs).toBe(2)
        expect(one.outcomes).not.toBe(two.outcomes)
    })
})

describe('query outcome channel (Way 2)', () => {
    const failed = (key: string, inputKey = '"x"'): QueryOutcomeEvent => ({
        queryId: 'planner/character',
        inputKey,
        key,
        outcome: { _tag: 'Failed', error: { _tag: 'CharacterNotFound' } },
    })

    it('delivers outcomes, drops exact repeats, and replays the latest per query + input to late subscribers', () => {
        const channel = createQueryOutcomeChannel()
        const seen: string[] = []
        const stop = channel.subscribe((e) =>
            seen.push(`${e.queryId}:${e.key}:${e.outcome._tag}`)
        )

        channel.publish(failed('a'))
        channel.publish(failed('a')) // second panel sharing the same fetch
        channel.publish(failed('b'))
        channel.publish({
            ...failed('c'),
            outcome: { _tag: 'Succeeded', value: 1 },
        })
        expect(seen).toEqual([
            'planner/character:a:Failed',
            'planner/character:b:Failed',
            'planner/character:c:Succeeded',
        ])

        stop()
        channel.publish(failed('d'))
        expect(seen.length).toBe(3)

        const late: string[] = []
        channel.subscribe((e) => late.push(`${e.key}:${e.outcome._tag}`))
        expect(late).toEqual(['d:Failed'])
    })

    it('replays newest last: a failed old input never overrides a newer success', () => {
        const channel = createQueryOutcomeChannel()
        channel.publish({
            ...failed('m0', '"main"'),
            outcome: { _tag: 'Succeeded', value: 1 },
        })
        channel.publish(failed('g1', '"ghost"')) // Break
        channel.publish({
            ...failed('m1', '"main"'),
            outcome: { _tag: 'Succeeded', value: 2 },
        }) // Fix
        const late: string[] = []
        channel.subscribe((e) => late.push(`${e.inputKey}:${e.outcome._tag}`))
        expect(late).toEqual(['"ghost":Failed', '"main":Succeeded'])
    })

    it('keeps one latest outcome per input and per registry (no cross-talk)', () => {
        const channel = createQueryOutcomeChannel()
        channel.publish(failed('k1', '"alice"'))
        channel.publish({
            ...failed('k2', '"bob"'),
            outcome: { _tag: 'Succeeded', value: 2 },
        })
        channel.publish({
            ...failed('k3', '"alice"'),
            queryId: 'other/character',
        })
        expect(
            channel.latest('planner/character', '"alice"')?.outcome._tag
        ).toBe('Failed')
        expect(channel.latest('planner/character', '"bob"')?.outcome._tag).toBe(
            'Succeeded'
        )
        expect(channel.latest('other/character', '"alice"')?.key).toBe('k3')

        const late: string[] = []
        channel.subscribe((e) => late.push(`${e.queryId}${e.inputKey}`))
        expect(late.sort()).toEqual([
            'other/character"alice"',
            'planner/character"alice"',
            'planner/character"bob"',
        ])
    })
})

describe('listen (Way 2 keys)', () => {
    type Msg =
        | { readonly _tag: 'A'; readonly input: string }
        | { readonly _tag: 'B' }
    const table = listen<Msg>('planner')({
        character: { succeeded: (v) => ({ _tag: 'A', input: String(v) }) },
        plan: { input: 'voltar-main', succeeded: () => ({ _tag: 'B' }) },
    })
    const ok = (queryId: string, inputKey: string) => ({
        queryId,
        inputKey,
        outcome: { _tag: 'Succeeded' as const, value: inputKey },
    })

    it('matches registry id + name, every input unless one is given', () => {
        expect(
            messageForOutcome({
                listens: table,
                event: ok('planner/character', '"a"'),
            })
        ).toEqual({ _tag: 'A', input: '"a"' })
        expect(
            messageForOutcome({
                listens: table,
                event: ok('planner/character', '"b"'),
            })
        ).toEqual({ _tag: 'A', input: '"b"' })
        expect(
            messageForOutcome({
                listens: table,
                event: ok('other/character', '"a"'),
            })
        ).toBeUndefined()
        expect(
            messageForOutcome({
                listens: table,
                event: ok('planner/plan', '"voltar-main"'),
            })
        ).toEqual({ _tag: 'B' })
        expect(
            messageForOutcome({
                listens: table,
                event: ok('planner/plan', '"someone-else"'),
            })
        ).toBeUndefined()
    })
})

describe('invalidations (Refetch / mutation invalidates)', () => {
    it('bumps the generation of every input, or of one input, and notifies', () => {
        const inv = createQueryInvalidations()
        const seen: string[] = []
        inv.subscribe((id, input) => seen.push(`${id}|${input ?? '*'}`))
        expect(inv.generation('planner/plan', '"a"')).toBe(0)
        inv.invalidate('planner/plan')
        expect(inv.generation('planner/plan', '"a"')).toBe(1)
        expect(inv.generation('planner/plan', '"b"')).toBe(1)
        inv.invalidate('planner/plan', '"a"')
        expect(inv.generation('planner/plan', '"a"')).toBe(2)
        expect(inv.generation('planner/plan', '"b"')).toBe(1)
        expect(inv.generation('other/plan', '"a"')).toBe(0)
        expect(seen).toEqual(['planner/plan|*', 'planner/plan|"a"'])
    })

    it('refetch(...) builds typed kit Commands', () => {
        const plannerRefetch = refetch('planner')
        expect(plannerRefetch({ name: 'plan' })).toEqual({
            _tag: 'Refetch',
            queryId: 'planner/plan',
        })
        expect(plannerRefetch({ name: 'plan', input: 'voltar-main' })).toEqual({
            _tag: 'Refetch',
            queryId: 'planner/plan',
            inputKey: '"voltar-main"',
        })
    })
})
