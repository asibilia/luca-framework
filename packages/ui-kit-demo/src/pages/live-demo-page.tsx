import {
    Badge,
    Button,
    Card,
    DataTable,
    Grid,
    Header,
    Section,
    Spacer,
    Stack,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { createServerValue, For, Island } from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'
import {
    DPS_BREAKDOWN_ROWS,
    UPGRADE_CANDIDATES,
    type DpsSourceRow,
    type UpgradeCandidate,
} from '../lib/gear-catalog.ts'
import {
    CATEGORY_FILTERS,
    filterButtonVariant,
} from '../models/live-demo-dps-chart.model.ts'
import { priorityTone } from '../models/live-demo-upgrade-explorer.model.ts'
import {
    demoPlanRoom,
    shellRenderedLabel,
    totalBreakdownDps,
} from '../models/live-demo.model.ts'
import { DEMO_PLAN_ID } from '../models/shell.model.ts'
import { UpgradeGainChart } from '../views/live-demo-upgrade-gain-chart.tsx'

/**
 * `/`: the live demo. Static server HTML (SSR per request, sent whole)
 * with islands: the character badge, control and panel share the page's
 * character model; the planner and trace islands share the planner model.
 */
export default function LiveDemoPage() {
    const renderedAt = createServerValue(() => Date.now())

    return (
        <Stack gap="lg">
            <Header
                title="Solid 2.0 + Effect 4.2 · Static HTML, Islands & Page Models"
                subtitle="Every page is static server HTML (readable with JS off); only islands ship JS and hydrate, all in one pass at load. Islands share state through page models (one Foldkit model per page, many islands), read with <Query>, and run Effect 4.2 typed server layers."
                badges={
                    <Stack direction="row" gap="xs">
                        <Badge tone="info">Static + Islands</Badge>
                        <Badge tone="neutral">
                            {shellRenderedLabel(renderedAt())}
                        </Badge>
                        <Badge tone="success">
                            Zero solid-js Imports in App
                        </Badge>
                        <Badge tone="violet">0 Effect Bytes in Browser</Badge>
                        <Island of={islands.characterBadge} props={{}} />
                    </Stack>
                }
            />

            <Section
                title="1. Independent <Query> Islands, Sent Whole"
                description="Each panel is an island with its own <Query> (createMemo, <Loading>, <Errored> and a default error notice inside the kit). The Worker awaits every read and sends one document. Break the character: the control, the header badge and the panel are three islands sharing one page model; the badge and panel share one fetch (Way 1) and show their own errors; the planner island listens and blocks itself (Way 2)."
                badge={<Island of={islands.characterControl} props={{}} />}
            >
                <Grid columns={3}>
                    <Island of={islands.characterOverview} props={{}} />
                    <Island of={islands.telemetry} props={{}} />
                    <Island of={islands.liveFeed} props={{}} />
                </Grid>
            </Section>

            <Section
                title="2. Interactive Foldkit-Style Feature Panel"
                description="Two islands, one page model: the planner edits and saves, the trace records every Message and shows the planner's save state. A lost save race keeps your edits on top of the newer server version. The planner and trace models persist across client navigation to the plan page (and back), and so does the plan's presence badge, without reconnecting."
                badge={
                    <Island
                        of={islands.roomPresence}
                        persist
                        props={{ room: demoPlanRoom, testId: 'plan-presence' }}
                    />
                }
            >
                <Grid columns="planner">
                    <Island
                        of={islands.planner}
                        props={{ planId: DEMO_PLAN_ID }}
                    />
                    <Island of={islands.trace} props={{}} />
                </Grid>
            </Section>

            <Section
                title="3. Progressive-Hydration Client Islands"
                description="Semantic server-rendered HTML tables ship with 0 island JS until each island's wake trigger fires."
            >
                <Island
                    of={islands.dpsChart}
                    props={{
                        rows: DPS_BREAKDOWN_ROWS,
                        totalDps: totalBreakdownDps(DPS_BREAKDOWN_ROWS),
                    }}
                    fallback={
                        <Card
                            title="Interactive DPS Simulator Breakdown"
                            testId="dps-island-fallback"
                            badge={
                                <Badge tone="neutral">
                                    Server HTML · 0 JS loaded
                                </Badge>
                            }
                        >
                            <Text variant="muted">
                                Hover, focus, or click anywhere on this card to
                                dynamically import the interactive bar chart
                                island. A filter clicked before it loads is
                                applied once it does.
                            </Text>
                            {/* Same labels as the island's filter buttons: the kit replays
                  the click that woke the island on the matching button. */}
                            <Stack direction="row" gap="xs">
                                <For
                                    each={CATEGORY_FILTERS}
                                    keyed={(cat) => cat}
                                >
                                    {(cat) => (
                                        <Button
                                            size="sm"
                                            variant={filterButtonVariant(
                                                'All',
                                                cat()
                                            )}
                                        >
                                            {cat()}
                                        </Button>
                                    )}
                                </For>
                            </Stack>
                            <DataTable<DpsSourceRow>
                                rows={DPS_BREAKDOWN_ROWS}
                                rowKey={(row) => row.id}
                                columns={[
                                    {
                                        key: 'ability',
                                        label: 'Source',
                                        render: (row) => (
                                            <Text variant="strong">
                                                {row.ability}
                                            </Text>
                                        ),
                                    },
                                    {
                                        key: 'category',
                                        label: 'Category',
                                        render: (row) => (
                                            <Badge>{row.category}</Badge>
                                        ),
                                    },
                                    {
                                        key: 'dps',
                                        label: 'DPS',
                                        render: (row) => (
                                            <Text variant="mono">
                                                {row.dps}
                                            </Text>
                                        ),
                                    },
                                    {
                                        key: 'share',
                                        label: 'Share',
                                        render: (row) => (
                                            <Text variant="mono">{`${row.sharePct}%`}</Text>
                                        ),
                                    },
                                ]}
                            />
                        </Card>
                    }
                />

                <Spacer size="lg" />

                <Island
                    of={islands.upgradeExplorer}
                    props={{
                        candidates: UPGRADE_CANDIDATES,
                        baselineDps: totalBreakdownDps(DPS_BREAKDOWN_ROWS),
                    }}
                    fallback={
                        <Card
                            title="Upgrade Path Explorer"
                            testId="upgrade-island-fallback"
                            badge={
                                <Badge tone="neutral">
                                    Server HTML · Waiting for viewport
                                </Badge>
                            }
                        >
                            <Text variant="muted">
                                Placed below the fold — scroll into view to
                                trigger IntersectionObserver and hydrate the
                                interactive comparison explorer.
                            </Text>
                            {/* The island's chart, drawn here from the saved candidates at zero JS. */}
                            <UpgradeGainChart candidates={UPGRADE_CANDIDATES} />
                            <DataTable<UpgradeCandidate>
                                rows={UPGRADE_CANDIDATES}
                                rowKey={(row) => row.id}
                                columns={[
                                    {
                                        key: 'item',
                                        label: 'Item',
                                        render: (row) => (
                                            <Text variant="strong">
                                                {row.itemName}
                                            </Text>
                                        ),
                                    },
                                    {
                                        key: 'boss',
                                        label: 'Boss',
                                        render: (row) => (
                                            <Text>{row.boss}</Text>
                                        ),
                                    },
                                    {
                                        key: 'gain',
                                        label: 'DPS Gain',
                                        render: (row) => (
                                            <Text variant="mono">{`+${row.dpsGain}`}</Text>
                                        ),
                                    },
                                    {
                                        key: 'priority',
                                        label: 'Priority',
                                        render: (row) => (
                                            <Badge
                                                tone={priorityTone(
                                                    row.priority
                                                )}
                                            >
                                                {row.priority}
                                            </Badge>
                                        ),
                                    },
                                ]}
                            />
                        </Card>
                    }
                />
            </Section>
        </Stack>
    )
}
