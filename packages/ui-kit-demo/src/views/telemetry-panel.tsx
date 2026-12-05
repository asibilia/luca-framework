import {
    Badge,
    Button,
    Card,
    Grid,
    Notice,
    Spinner,
    Stack,
    StatTile,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { AgentActions, createModel, Query } from '@alecsibilia/ui-kit/view'

import { formatClock, formatCount } from '../models/format.model.ts'
import {
    initialTelemetryRequestModel,
    retryButtonLabel,
    telemetryAgent,
    telemetryInput,
    telemetryStatusBadge,
    updateTelemetryRequest,
} from '../models/telemetry.model.ts'
import { plannerQueries } from '../queries/planner.queries.ts'

export function TelemetryPanel() {
    const [req, send] = createModel({
        init: initialTelemetryRequestModel,
        update: updateTelemetryRequest,
    })

    return (
        <Card
            tone="default"
            title="Realm Sim Telemetry"
            testId="telemetry-card"
            badge={<Badge tone="warning">Slowest read · ~120ms</Badge>}
        >
            <AgentActions
                panel="telemetry"
                actions={telemetryAgent}
                context={undefined}
                send={send}
            />
            <Query
                query={plannerQueries.simStats}
                input={telemetryInput(req())}
                pending={<Spinner label="Sampling sim telemetry..." />}
                ok={(stats, meta) => (
                    <Stack gap="sm">
                        <Stack
                            direction="row"
                            justify="between"
                            align="center"
                            gap="xs"
                        >
                            <Badge
                                tone={
                                    telemetryStatusBadge(
                                        meta.isPending(),
                                        stats
                                    ).tone
                                }
                            >
                                {
                                    telemetryStatusBadge(
                                        meta.isPending(),
                                        stats
                                    ).label
                                }
                            </Badge>
                            <Text variant="mono">
                                {formatClock(stats.sampled_at)}
                            </Text>
                        </Stack>

                        <Grid columns={2}>
                            <StatTile
                                label="Iterations / s"
                                value={formatCount(stats.iterations_per_sec)}
                            />
                            <StatTile
                                label="Queue Depth"
                                value={stats.queue_depth}
                                hint={`${stats.active_workers} workers · p95 ${stats.p95_latency_ms}ms`}
                            />
                        </Grid>

                        <Stack direction="row" gap="xs">
                            <Button
                                size="sm"
                                testId="telemetry-refresh-btn"
                                disabled={meta.isPending()}
                                onClick={() =>
                                    send({ _tag: 'RefreshRequested' })
                                }
                            >
                                Refresh Telemetry
                            </Button>
                            <Button
                                size="sm"
                                variant="danger"
                                testId="telemetry-error-btn"
                                disabled={meta.isPending()}
                                onClick={() => send({ _tag: 'ErrorSimulated' })}
                            >
                                Simulate Typed Error
                            </Button>
                        </Stack>
                    </Stack>
                )}
                // Exhaustive error cases (missing a tag = tsc error), each with the
                // same meta as ok. Retrying is a Message: RetryRequested returns the
                // kit's Refetch Command (or a new input); meanwhile the error stays and
                // meta.isPending() is true.
                error={{
                    SimOverloaded: (overloaded, meta) => (
                        <Notice
                            tone="danger"
                            title={`SimOverloaded · Queue ${overloaded.queue_depth}`}
                            description={`${overloaded.message} (Retry suggested in ${overloaded.retry_after_sec}s)`}
                            action={
                                <Button
                                    size="sm"
                                    variant="primary"
                                    testId="telemetry-retry-btn"
                                    disabled={meta.isPending()}
                                    onClick={() =>
                                        send({ _tag: 'RetryRequested' })
                                    }
                                >
                                    {retryButtonLabel(
                                        meta.isPending(),
                                        'Retry Telemetry'
                                    )}
                                </Button>
                            }
                        />
                    ),
                    ValidationFailed: (invalid) => (
                        <Notice
                            tone="danger"
                            title="Telemetry Request Rejected"
                            description={invalid.message}
                        />
                    ),
                    Unexpected: (unexpected, meta) => (
                        <Notice
                            tone="danger"
                            title="Telemetry Unavailable"
                            description={unexpected.message}
                            action={
                                <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={meta.isPending()}
                                    onClick={() =>
                                        send({ _tag: 'RetryRequested' })
                                    }
                                >
                                    {retryButtonLabel(
                                        meta.isPending(),
                                        'Try again'
                                    )}
                                </Button>
                            }
                        />
                    ),
                }}
            />
        </Card>
    )
}
