import {
    Badge,
    Button,
    Card,
    DataTable,
    Stack,
    Text,
} from '@alecsibilia/ui-kit/ui'
import { createModel, type QueryMeta } from '@alecsibilia/ui-kit/view'

import {
    feedCardTone,
    feedChannelTone,
    feedEvents,
    feedLatencyLabel,
    feedPulseKey,
    feedStatusBadge,
    feedTickLabel,
    feedToggleLabel,
    initialLiveFeedModel,
    isPollDisabled,
    liveFeedSubscriptions,
    updateLiveFeed,
} from '../models/live-feed.model.ts'
import type {
    FeedEvent,
    LiveFeedSnapshot,
} from '../schemas/live-feed.schema.ts'

/**
 * The live feed. Server data comes as the `liveFeed` `<Query>` value
 * (`props.snapshot`: first paint and "Poll Now") and as channel pushes
 * (Messages into the model); the view shows the newer of the two.
 */
export function LiveFeedPanel(props: {
    /** The `liveFeed` query's value (a live view: "Poll Now" updates it in place). */
    readonly snapshot: LiveFeedSnapshot
    /** The `liveFeed` `<Query>`'s meta: `isPending()` while "Poll Now" refetches. */
    readonly meta: QueryMeta
}) {
    const [feed, send] = createModel({
        init: initialLiveFeedModel,
        update: updateLiveFeed,
        subscriptions: liveFeedSubscriptions,
    })

    return (
        <Card
            tone={feedCardTone(feed())}
            pulseKey={feedPulseKey(feed(), props.snapshot)}
            title="Live Market & Raid Feed"
            testId="live-feed-card"
            badge={
                <Stack direction="row" gap="xs" align="center">
                    <Badge tone="info">
                        {feedLatencyLabel(feed(), props.snapshot)}
                    </Badge>
                    <Badge tone={feedStatusBadge(feed(), props.meta).tone}>
                        {feedStatusBadge(feed(), props.meta).label}
                    </Badge>
                </Stack>
            }
        >
            <Stack direction="row" justify="between" align="center" gap="sm">
                <Text variant="mono">
                    {feedTickLabel(feed(), props.snapshot)}
                </Text>
                <Stack direction="row" gap="xs">
                    <Button
                        size="sm"
                        testId="feed-toggle-btn"
                        onClick={() => send({ _tag: 'ModeToggled' })}
                    >
                        {feedToggleLabel(feed())}
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        testId="feed-refresh-btn"
                        disabled={isPollDisabled(props.meta)}
                        onClick={() => send({ _tag: 'RefreshRequested' })}
                    >
                        Poll Now
                    </Button>
                </Stack>
            </Stack>

            <DataTable<FeedEvent>
                rows={feedEvents(feed(), props.snapshot)}
                rowKey={(row) => row.id}
                columns={[
                    {
                        key: 'channel',
                        label: 'Feed',
                        render: (row) => (
                            <Badge tone={feedChannelTone(row.channel)}>
                                {row.channel}
                            </Badge>
                        ),
                    },
                    {
                        key: 'summary',
                        label: 'Event',
                        render: (row) => <Text>{row.summary}</Text>,
                    },
                    {
                        key: 'delta',
                        label: 'Delta',
                        render: (row) => (
                            <Text variant="mono">{row.delta}</Text>
                        ),
                    },
                ]}
            />
        </Card>
    )
}
