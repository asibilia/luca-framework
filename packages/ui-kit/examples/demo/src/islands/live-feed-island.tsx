import { Badge, Card, Spinner } from '@alecsibilia/ui-kit/ui'
import { Query } from '@alecsibilia/ui-kit/view'

import { plannerQueries } from '../queries/planner.queries.ts'
import { LiveFeedPanel } from '../views/live-feed-panel.tsx'

/** Island: the live feed (first paint from the `liveFeed` query, then the Durable Object channel). */
export default function LiveFeedIsland() {
    return (
        <Query
            query={plannerQueries.liveFeed}
            input={0}
            pending={
                <Card
                    title="Live Market & Raid Feed"
                    badge={<Badge tone="info">Server read · ~60ms</Badge>}
                >
                    <Spinner label="Connecting to live feed..." />
                </Card>
            }
            ok={(snapshot, meta) => (
                <LiveFeedPanel snapshot={snapshot} meta={meta} />
            )}
        />
    )
}
