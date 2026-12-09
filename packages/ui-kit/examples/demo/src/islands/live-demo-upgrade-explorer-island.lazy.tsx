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

import type { UpgradeCandidate } from '../lib/gear-catalog.ts'
import {
    choiceVariant,
    filteredCandidates,
    initialExplorerModel,
    PRIORITY_FILTERS,
    rankLabel,
    selectionView,
    updateExplorer,
} from '../models/live-demo-upgrade-explorer.model.ts'
import { UpgradeGainChart } from '../views/live-demo-upgrade-gain-chart.tsx'

export interface UpgradeExplorerIslandProps {
    readonly candidates: readonly UpgradeCandidate[]
    readonly baselineDps: number
}

export default function UpgradeExplorerIsland(
    props: UpgradeExplorerIslandProps
) {
    const [state, send] = createModel({
        init: initialExplorerModel,
        update: updateExplorer,
    })

    const selection = () =>
        selectionView(state(), props.candidates, props.baselineDps)

    return (
        <Card
            tone="success"
            pulseKey={`${state().selectedId}:${state().priorityFilter}`}
            title="Upgrade Path Explorer"
            testId="upgrade-island-active"
            badge={
                <Badge tone="success">Client Island · Hydrated on scroll</Badge>
            }
        >
            <Stack direction="row" justify="between" align="center" gap="sm">
                <Text variant="muted">
                    Woken automatically via IntersectionObserver — click an item
                    to compare projected DPS:
                </Text>
                <Stack direction="row" gap="xs">
                    <For each={PRIORITY_FILTERS} keyed={(pf) => pf}>
                        {(pf) => (
                            <Button
                                size="sm"
                                variant={choiceVariant(
                                    state().priorityFilter,
                                    pf()
                                )}
                                onClick={() =>
                                    send({
                                        _tag: 'PriorityFiltered',
                                        filter: pf(),
                                    })
                                }
                            >
                                {pf()}
                            </Button>
                        )}
                    </For>
                </Stack>
            </Stack>

            <Stack direction="row" gap="xs">
                <For
                    each={filteredCandidates(state(), props.candidates)}
                    keyed={(item) => item.id}
                >
                    {(item) => (
                        <Button
                            size="sm"
                            variant={choiceVariant(selection().id, item().id)}
                            onClick={() =>
                                send({
                                    _tag: 'CandidateSelected',
                                    id: item().id,
                                })
                            }
                        >
                            {`${item().itemName} (+${item().dpsGain})`}
                        </Button>
                    )}
                </For>
            </Stack>

            <Grid columns={3}>
                <StatTile
                    label="Selected Upgrade"
                    value={selection().itemName}
                    hint={selection().bossHint}
                />
                <StatTile
                    label="Projected DPS"
                    value={selection().projectedDps}
                    hint={`+${selection().dpsGain} over ${props.baselineDps} baseline`}
                />
                <StatTile
                    label="Priority Tier"
                    value={selection().priority}
                    hint={selection().slotHint}
                />
            </Grid>

            <Stack direction="row" gap="sm" align="center">
                <Button
                    size="sm"
                    onClick={() =>
                        send({
                            _tag: 'RankRequested',
                            candidates: props.candidates,
                        })
                    }
                >
                    Rank by expected gain
                </Button>
                <Text variant="muted">{rankLabel(state())}</Text>
            </Stack>

            <UpgradeGainChart
                candidates={filteredCandidates(state(), props.candidates)}
            />

            <BarChart
                max={selection().projectedDps + 80}
                items={[
                    {
                        id: 'current',
                        label: 'Current Loadout',
                        value: props.baselineDps,
                        unit: ' dps',
                    },
                    {
                        id: 'candidate',
                        label: selection().withLabel,
                        value: selection().projectedDps,
                        unit: ' dps',
                    },
                ]}
            />
        </Card>
    )
}
