import {
    Badge,
    Card,
    Grid,
    Notice,
    StatTile,
    Text,
} from '@alecsibilia/ui-kit/ui'

import type { Availability } from '../models/planner.model.ts'

type Blocked = Extract<Availability, { readonly _tag: 'Blocked' }>

/**
 * Planner view while the character query is failing elsewhere on the page.
 * Reads `props.blocked` fields directly (no destructuring) so a repeated
 * `CharacterUnavailable` updates the text in place: `<Match>` keeps this
 * component mounted while the tag stays `Blocked`.
 */
export function BlockedPanel(props: { readonly blocked: Blocked }) {
    return (
        <Card
            tone="danger"
            title="Gear Loadout Planner · Blocked"
            testId="planner-blocked-card"
            badge={<Badge tone="danger">{props.blocked.reason}</Badge>}
        >
            <Notice
                tone="warning"
                title="Character unavailable"
                description="The planner needs a loaded character. It listens to the character query (Way 2) and unblocks itself when the character loads again."
            />
            <Grid columns={2}>
                <StatTile
                    label="Reason"
                    value={props.blocked.reason}
                    hint="From CharacterUnavailable"
                />
                <StatTile
                    label="Failures while blocked"
                    value={props.blocked.failures}
                    hint="Same-tag update, same DOM"
                />
            </Grid>
            <Text variant="mono">{props.blocked.detail}</Text>
        </Card>
    )
}
