import { describe, expect, it } from 'bun:test'

import rankTask, {
    type RankCandidate,
} from './live-demo-upgrade-rank.task.lazy.ts'

/** Runs the task the way the kit does, with nothing aborting it. */
function rank(candidates: readonly RankCandidate[]) {
    return rankTask.run({
        input: { candidates },
        signal: new AbortController().signal,
        progress: () => {},
    })
}

const often: RankCandidate = {
    id: 'often',
    itemName: 'Often',
    dpsGain: 48,
    dropChancePct: 14,
}
const best: RankCandidate = {
    id: 'best',
    itemName: 'Best',
    dpsGain: 21.5,
    dropChancePct: 50,
}
const rare: RankCandidate = {
    id: 'rare',
    itemName: 'Rare',
    dpsGain: 90,
    dropChancePct: 5,
}
const odd: RankCandidate = {
    id: 'odd',
    itemName: 'Odd',
    dpsGain: 12.345,
    dropChancePct: 10,
}

describe('the upgrade rank browser task', () => {
    it('ranks the candidate with the best expected gain (dps gain times drop chance)', async () => {
        // 48 * 14% = 6.72, 21.5 * 50% = 10.75, 90 * 5% = 4.5.
        expect(await rank([often, best, rare])).toEqual({
            _tag: 'Ok',
            value: { itemName: 'Best', expectedGain: 10.75 },
        })
        // Rounded to cents: 12.345 * 10% = 1.23.
        expect(await rank([odd])).toEqual({
            _tag: 'Ok',
            value: { itemName: 'Odd', expectedGain: 1.23 },
        })
    })

    it('fails with NoUpgrades when there is nothing to rank', async () => {
        expect(await rank([])).toEqual({
            _tag: 'Err',
            error: {
                _tag: 'NoUpgrades',
                message: 'no upgrade candidates to rank',
            },
        })
    })
})
