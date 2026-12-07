import { err, ok } from '@alecsibilia/ui-kit/logic'
import { defineBrowserTask } from '@alecsibilia/ui-kit/tasks'
import { Effect } from 'effect'

import type { UpgradeCandidate } from '../lib/gear-catalog.ts'

/**
 * Browser task: rank upgrade candidates by expected DPS gain (gain times
 * drop chance), in the browser. Its own chunk, loaded the first time the
 * upgrade explorer asks; Effect is allowed here and nowhere else in the
 * browser.
 */
export interface RankCandidate {
    readonly id: UpgradeCandidate['id']
    readonly itemName: string
    readonly dpsGain: number
    readonly dropChancePct: number
}

export interface UpgradeRankInput {
    readonly candidates: readonly RankCandidate[]
}

export interface RankedUpgrade {
    readonly itemName: string
    readonly expectedGain: number
}

export interface NoUpgrades {
    readonly _tag: 'NoUpgrades'
    readonly message: string
}

const expected = (candidate: RankCandidate): RankedUpgrade => ({
    itemName: candidate.itemName,
    expectedGain: Math.round(candidate.dpsGain * candidate.dropChancePct) / 100,
})

const better = (best: RankedUpgrade, next: RankedUpgrade): RankedUpgrade =>
    next.expectedGain > best.expectedGain ? next : best

export default defineBrowserTask({
    run: ({ input }: { readonly input: UpgradeRankInput }) =>
        Effect.runPromise(
            Effect.succeed(input.candidates.map(expected)).pipe(
                Effect.map(([first, ...rest]) =>
                    first === undefined
                        ? err<NoUpgrades>({
                              _tag: 'NoUpgrades',
                              message: 'no upgrade candidates to rank',
                          })
                        : ok(rest.reduce(better, first))
                )
            )
        ),
})
