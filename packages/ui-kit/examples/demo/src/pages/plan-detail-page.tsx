import {
    Card,
    CursorSurface,
    DataTable,
    Grid,
    Header,
    Spinner,
    Stack,
    StatTile,
    Tabs,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { ChartAxis, ChartBars, ChartFrame } from '@alecsibilia/ui-kit/ui/chart'
import {
    Head,
    Island,
    Match,
    Query,
    type PageProps,
} from '@alecsibilia/ui-kit/view'

import { islands } from '../islands.ts'
import {
    planDpsChart,
    planHead,
    planRoomOf,
    planSavedLabel,
    planStatRows,
    planTabs,
    planTabView,
    planTitle,
    type PlanDetailRoute,
    type SlotDpsRow,
    type SlotStatRow,
} from '../models/plan-detail.model.ts'
import type { AppPaths, RouteMsg } from '../models/shell.model.ts'
import { plannerQueries } from '../queries/planner.queries.ts'
import type { GearPlan } from '../schemas/planner.schema.ts'

/**
 * The Stats tab: the saved plan, read-only. Its DPS chart is `/ui/chart`
 * parts drawn from the plan's `<Query ok>` data, so it is in the server
 * HTML and ships no island JS (saved data; `ui-kit-architecture.md`, Charts).
 */
function PlanStats(props: { readonly plan: GearPlan }) {
    const chart = () => planDpsChart(props.plan)
    return (
        <Card title="Saved loadout" testId="plan-stats-card">
            <Grid columns={3}>
                <StatTile
                    label="DPS"
                    value={props.plan.dps}
                    hint="Server value"
                />
                <StatTile
                    label="Revision"
                    value={planSavedLabel(props.plan)}
                    hint="From the plan query"
                />
                <StatTile
                    label="Character"
                    value={props.plan.character_name}
                    hint={props.plan.plan_id}
                />
            </Grid>
            <ChartFrame<SlotDpsRow>
                caption="DPS by slot"
                description="Bars of the DPS each saved item adds, one per gear slot. An empty slot adds none."
                width={chart().geometry.width}
                height={chart().geometry.height}
                columns={[
                    { key: 'slot', label: 'Slot' },
                    { key: 'item', label: 'Item' },
                    { key: 'dps', label: 'DPS' },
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
            <DataTable<SlotStatRow>
                rows={planStatRows(props.plan)}
                rowKey={(row) => row.id}
                columns={[
                    {
                        key: 'slot',
                        label: 'Slot',
                        render: (row) => (
                            <Text variant="strong">{row.slot}</Text>
                        ),
                    },
                    {
                        key: 'item',
                        label: 'Item',
                        render: (row) => <Text>{row.item}</Text>,
                    },
                    {
                        key: 'dps',
                        label: 'DPS',
                        render: (row) => <Text variant="mono">{row.dps}</Text>,
                    },
                ]}
            />
        </Card>
    )
}

/**
 * `/plans/:planId?tab=gear|stats`. The plan id and tab are route data
 * (`props.route`). Static server HTML: the tabs are plain links (a full
 * page load), the head and the Stats tab come from a server-side
 * `<Query>`, and the Gear tab is the planner and trace islands (sharing the
 * planner page model, as on `/`), the live notes and their members.
 *
 * Live room (`plan:<planId>`): presence in the header, live cursors over
 * the whole page (the `plan` room type declares `cursors: true`; the
 * overlay is the kit's, inside `<CursorSurface>`), the collaborative notes.
 */
export default function PlanDetailPage(
    props: PageProps<PlanDetailRoute, AppPaths, RouteMsg>
) {
    return (
        <CursorSurface>
            <Stack gap="lg">
                <Header
                    title={planTitle(props.route)}
                    subtitle="A detail route with a path param (:planId) and a search param (?tab=gear|stats), both decoded by the route table and handed to the page as data."
                    badges={
                        <Island
                            of={islands.roomPresence}
                            persist
                            props={{
                                room: planRoomOf(props.route),
                                testId: 'plan-presence',
                            }}
                        />
                    }
                />
                <Tabs
                    label="Plan sections"
                    variant="segmented"
                    items={planTabs(props.route, props.paths)}
                />
                <Query
                    query={plannerQueries.plan}
                    input={props.route.params.planId}
                    pending={
                        <Card title="Plan">
                            <Spinner label="Loading the plan..." />
                        </Card>
                    }
                    ok={(plan) => (
                        <Stack gap="lg">
                            <Head head={planHead(props.route, plan)} />
                            <Match on={planTabView(props.route)}>
                                {{
                                    Gear: () => (
                                        <Grid columns="planner">
                                            <Island
                                                of={islands.planner}
                                                props={{
                                                    planId: props.route.params
                                                        .planId,
                                                }}
                                            />
                                            <Island
                                                of={islands.trace}
                                                props={{}}
                                            />
                                        </Grid>
                                    ),
                                    Stats: () => <PlanStats plan={plan} />,
                                }}
                            </Match>
                        </Stack>
                    )}
                />
                {/* Outside the plan <Query>: their reads start with it, not after it. */}
                <Match on={planTabView(props.route)}>
                    {{
                        Gear: () => (
                            <Grid columns={2}>
                                <Island
                                    of={islands.planNotes}
                                    props={{
                                        planId: props.route.params.planId,
                                    }}
                                />
                                <Island
                                    of={islands.planMembers}
                                    props={{
                                        planId: props.route.params.planId,
                                    }}
                                />
                            </Grid>
                        ),
                        Stats: () => null,
                    }}
                </Match>
            </Stack>
            <Island
                of={islands.liveCursors}
                props={{ room: planRoomOf(props.route) }}
            />
        </CursorSurface>
    )
}
