import type {
    RankCandidate,
    RankedUpgrade,
} from './live-demo-upgrade-rank.task.lazy.ts'

/**
 * The upgrade rank task's worker script: works out each candidate's
 * expected DPS gain (gain times drop chance, rounded to cents) off the main
 * thread. The task starts it with `new Worker(new URL(...))`, and
 * `src/browser-tasks.ts` declares it (`workers: { liveDemoUpgradeRank }`),
 * so `ui-kit prerender` writes its own CSP in `_headers`.
 */
const expected = (candidate: RankCandidate): RankedUpgrade => ({
    itemName: candidate.itemName,
    expectedGain: Math.round(candidate.dpsGain * candidate.dropChancePct) / 100,
})

self.addEventListener(
    'message',
    (event: MessageEvent<readonly RankCandidate[]>) => {
        self.postMessage(event.data.map(expected))
    }
)
