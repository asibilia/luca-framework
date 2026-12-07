import { err, ok, TaskUnavailable } from '@alecsibilia/ui-kit/logic'
import { story } from '@alecsibilia/ui-kit/test'
import { describe, expect, it } from 'bun:test'

import {
    initialExplorerModel,
    rankLabel,
    updateExplorer,
    type ExplorerMsg,
    type UpgradeRank,
} from './live-demo-upgrade-explorer.model.ts'

import { browserTasks } from '../browser-tasks.ts'
import type { UpgradeCandidate } from '../lib/gear-catalog.ts'

const candidates: readonly UpgradeCandidate[] = [
    {
        id: 'upg-blade',
        itemName: 'Test Blade',
        slot: 'weapon',
        boss: 'Test Boss',
        dpsGain: 48,
        dropChancePct: 14,
        priority: 'BiS',
    },
    {
        id: 'upg-charm',
        itemName: 'Test Charm',
        slot: 'trinket',
        boss: 'Other Boss',
        dpsGain: 20,
        dropChancePct: 50,
        priority: 'High',
    },
]

const requested: ExplorerMsg = { _tag: 'RankRequested', candidates }

const ranked: UpgradeRank = {
    _tag: 'Ranked',
    itemName: 'Test Charm',
    expectedGain: 10,
}

const noUpgrades = {
    _tag: 'NoUpgrades',
    message: 'no upgrade candidates to rank',
}

/** The one Command a rank request issues. */
function rankCommand() {
    const run = story(updateExplorer, initialExplorerModel)
    run.send(requested)
    const [command, ...rest] = run.lastCommands()
    expect(rest).toEqual([])
    if (command === undefined) throw new Error('RankRequested ran no task')
    return command
}

describe('upgrade explorer: ranking in the browser', () => {
    it('RankRequested sets Ranking and runs the rank task once, keyed, with each candidate it ranks', () => {
        const run = story(updateExplorer, initialExplorerModel)
        run.send(requested)
        expect(run.model().rank).toEqual({ _tag: 'Ranking' })
        const command = rankCommand()
        expect(command._tag).toBe('RunTask')
        expect(command.task).toBe(browserTasks.liveDemoUpgradeRank)
        expect(command.key).toBe('upgrade-rank')
        expect(command.input).toEqual({
            candidates: [
                {
                    id: 'upg-blade',
                    itemName: 'Test Blade',
                    dpsGain: 48,
                    dropChancePct: 14,
                },
                {
                    id: 'upg-charm',
                    itemName: 'Test Charm',
                    dpsGain: 20,
                    dropChancePct: 50,
                },
            ],
        })
    })

    it('the task result becomes RankFinished: Ok is Ranked, an error is RankFailed with its message', () => {
        const { toMessage } = rankCommand()
        const value = { itemName: 'Test Charm', expectedGain: 10 }
        expect(toMessage(ok(value))).toEqual({
            _tag: 'RankFinished',
            rank: ranked,
        })
        expect(toMessage(err(noUpgrades))).toEqual({
            _tag: 'RankFinished',
            rank: { _tag: 'RankFailed', message: noUpgrades.message },
        })
        expect(toMessage(err(TaskUnavailable))).toEqual({
            _tag: 'RankFinished',
            rank: { _tag: 'RankFailed', message: TaskUnavailable.message },
        })
    })

    it('RankFinished stores the rank, and rankLabel says each state', () => {
        const run = story(updateExplorer, initialExplorerModel)
        expect(rankLabel(run.model())).toBe('Not ranked yet.')
        run.send(requested)
        expect(rankLabel(run.model())).toBe('Ranking in the browser...')
        run.send({ _tag: 'RankFinished', rank: ranked })
        expect(run.lastCommands()).toEqual([])
        expect(run.model().rank).toEqual(ranked)
        expect(rankLabel(run.model())).toBe(
            'Best expected gain: Test Charm (+10 dps per kill)'
        )
        const failed: UpgradeRank = {
            _tag: 'RankFailed',
            message: noUpgrades.message,
        }
        run.send({ _tag: 'RankFinished', rank: failed })
        expect(rankLabel(run.model())).toBe('no upgrade candidates to rank')
    })
})
