import { err, ok } from '@alecsibilia/ui-kit/logic'
import { defineBrowserTask } from '@alecsibilia/ui-kit/tasks'
import type { BrowserTaskArgs } from '@alecsibilia/ui-kit/tasks'
import { Effect } from 'effect'

import type { UpgradeCandidate } from '../lib/gear-catalog.ts'

/**
 * Browser task: rank upgrade candidates by expected DPS gain (gain times
 * drop chance), in the browser. Its own chunk, loaded the first time the
 * upgrade explorer asks; Effect is allowed here and nowhere else in the
 * browser. Its worker script (`live-demo-upgrade-rank.worker.ts`) works
 * out the gains; an aborted run terminates it.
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

/** The expected gain of each candidate, from the worker script of this task. */
const expectedGains = ({
    candidates,
    signal,
}: {
    readonly candidates: readonly RankCandidate[]
    readonly signal: AbortSignal
}): Promise<readonly RankedUpgrade[]> =>
    new Promise((resolve, reject) => {
        // A module specifier, like an import specifier: Vite bundles the
        // script and rewrites it to the URL of the built file (a template
        // literal, so it reads as a specifier, not as a string the task ships).
        const worker = new Worker(
            new URL(`./live-demo-upgrade-rank.worker.ts`, import.meta.url),
            { type: 'module' }
        )
        signal.addEventListener(
            'abort',
            () => {
                worker.terminate()
                reject(signal.reason)
            },
            { once: true }
        )
        worker.addEventListener(
            'message',
            (event: MessageEvent<readonly RankedUpgrade[]>) => {
                worker.terminate()
                resolve(event.data)
            }
        )
        worker.addEventListener('error', (event) => {
            worker.terminate()
            reject(new Error(event.message))
        })
        worker.postMessage(candidates)
    })

const better = (best: RankedUpgrade, next: RankedUpgrade): RankedUpgrade =>
    next.expectedGain > best.expectedGain ? next : best

export default defineBrowserTask({
    run: ({ input, signal }: BrowserTaskArgs<UpgradeRankInput>) =>
        Effect.runPromise(
            Effect.promise(() =>
                expectedGains({ candidates: input.candidates, signal })
            ).pipe(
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
