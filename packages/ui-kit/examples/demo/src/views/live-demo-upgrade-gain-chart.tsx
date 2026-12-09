import { ChartAxis, ChartBars, ChartFrame } from '@alecsibilia/ui-kit/ui/chart'

import type { UpgradeCandidate } from '../lib/gear-catalog.ts'
import {
    upgradeGainChart,
    type UpgradeGainRow,
} from '../models/live-demo-upgrade-explorer.model.ts'

/**
 * The upgrade candidates' DPS gain, drawn with the kit's `/ui/chart` parts.
 * One view, two places (`ui-kit-architecture.md`, Charts): the live demo
 * page renders it at zero JS from the saved candidates, as the upgrade
 * explorer's fallback, and the `visible` explorer island renders it from
 * the candidates its filter shows once it wakes.
 */
export function UpgradeGainChart(props: {
    readonly candidates: readonly UpgradeCandidate[]
}) {
    const chart = () => upgradeGainChart(props.candidates)
    return (
        <ChartFrame<UpgradeGainRow>
            caption="DPS gain per upgrade"
            description="Bars of the DPS each upgrade candidate adds, labelled by the boss that drops it."
            width={chart().geometry.width}
            height={chart().geometry.height}
            columns={[
                { key: 'item', label: 'Item' },
                { key: 'boss', label: 'Boss' },
                { key: 'dpsGain', label: 'DPS gain' },
            ]}
            rows={chart().rows}
            rowKey={(row) => row.id}
        >
            <ChartAxis
                side="left"
                at={chart().geometry.valueAxisAt}
                ticks={chart().geometry.valueTicks}
            />
            <ChartAxis
                side="bottom"
                at={chart().geometry.barAxisAt}
                ticks={chart().geometry.barTicks}
            />
            <ChartBars marks={chart().geometry.bars} />
        </ChartFrame>
    )
}
