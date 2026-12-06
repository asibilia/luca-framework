import {
    Badge,
    BarChart,
    Button,
    Card,
    Grid,
    Stack,
    StatTile,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { createModel, For } from '@alecsibilia/ui-kit/view'

import type { DpsSourceRow } from '../lib/gear-catalog.ts'
import {
    CATEGORY_FILTERS,
    filterButtonVariant,
    filteredDps,
    sharePctLabel,
    updateFilter,
    chartBars,
    visibleCount,
    type CategoryFilter,
} from '../models/live-demo-dps-chart.model.ts'

export interface DpsChartIslandProps {
    readonly rows: readonly DpsSourceRow[]
    readonly totalDps: number
}

export default function DpsChartIsland(props: DpsChartIslandProps) {
    const [filter, send] = createModel({
        init: 'All' as CategoryFilter,
        update: updateFilter,
    })

    return (
        <Card
            tone="violet"
            pulseKey={filter()}
            title="Interactive DPS Simulator Breakdown"
            testId="dps-island-active"
            badge={<Badge tone="violet">Client Island · JS Loaded</Badge>}
        >
            <Stack direction="row" justify="between" align="center" gap="sm">
                <Text variant="muted">
                    Hydrated lazily on first interaction — filter damage sources
                    live:
                </Text>
                <Stack direction="row" gap="xs">
                    <For each={CATEGORY_FILTERS} keyed={(cat) => cat}>
                        {(cat) => (
                            <Button
                                size="sm"
                                variant={filterButtonVariant(filter(), cat())}
                                onClick={() =>
                                    send({ _tag: 'Selected', filter: cat() })
                                }
                            >
                                {cat()}
                            </Button>
                        )}
                    </For>
                </Stack>
            </Stack>

            <Grid columns={3}>
                <StatTile
                    label="Filtered DPS"
                    value={filteredDps(props.rows, filter())}
                    hint={`Filter: ${filter()}`}
                />
                <StatTile
                    label="Share of Total"
                    value={sharePctLabel(
                        filteredDps(props.rows, filter()),
                        props.totalDps
                    )}
                    hint={`of ${props.totalDps} total DPS`}
                />
                <StatTile
                    label="Sources Shown"
                    value={visibleCount(props.rows, filter())}
                    hint="Zero Effect in island chunk"
                />
            </Grid>

            <BarChart items={chartBars(props.rows, filter())} />
        </Card>
    )
}
