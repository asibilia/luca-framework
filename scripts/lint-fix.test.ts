import { describe, expect, test } from 'bun:test'

import { fixUntilStable } from './lint-fix'

/** A fake fix round that reports `counts` in turn, then 0. */
const rounds = (counts: number[]) => {
    const left = [...counts]
    const calls = { count: 0 }
    const fix = async (): Promise<number> => {
        calls.count += 1
        return left.shift() ?? 0
    }
    return { fix, calls }
}

describe('fixUntilStable', () => {
    test('stops as soon as no findings are left', async () => {
        const { fix, calls } = rounds([7, 3, 0, 0])
        expect(await fixUntilStable({ fix, max_rounds: 10 })).toEqual({
            rounds: 3,
            findings: 0,
        })
        expect(calls.count).toBe(3)
    })

    test('stops when a round leaves as many findings as the one before', async () => {
        const { fix } = rounds([7, 4, 4, 1])
        expect(await fixUntilStable({ fix, max_rounds: 10 })).toEqual({
            rounds: 3,
            findings: 4,
        })
    })

    test('never runs more than max_rounds', async () => {
        const { fix, calls } = rounds([9, 8, 7, 6, 5])
        expect(await fixUntilStable({ fix, max_rounds: 3 })).toEqual({
            rounds: 3,
            findings: 7,
        })
        expect(calls.count).toBe(3)
    })
})
