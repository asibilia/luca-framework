import { Badge, Card, Spinner } from '@alecsibilia/ui-kit/ui'
import { Query } from '@alecsibilia/ui-kit/view'

import { plannerQueries } from '../queries/planner.queries.ts'
import { PlannerWorkspace } from '../views/planner-workspace.tsx'

/**
 * Island: the planner (its own `<Query>` of the plan, so the kit's refetch
 * after a save updates it in place). Drafts and save state live in the
 * page's planner model, shared with the trace island.
 */
export default function PlannerIsland(props: { readonly planId: string }) {
    return (
        <Query
            query={plannerQueries.plan}
            input={props.planId}
            pending={
                <Card
                    title="Gear Loadout Planner"
                    badge={<Badge tone="info">Server read · ~80ms</Badge>}
                >
                    <Spinner label="Loading saved gear loadout..." />
                </Card>
            }
            ok={(plan, meta) => <PlannerWorkspace plan={plan} meta={meta} />}
        />
    )
}
