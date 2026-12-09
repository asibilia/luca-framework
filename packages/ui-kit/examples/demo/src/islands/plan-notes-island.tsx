import { Badge, Card, Spinner, Stack, Text } from '@alecsibilia/ui-kit/ui'
import { createModel, Island, Query } from '@alecsibilia/ui-kit/view'

import {
    initPlanNotes,
    notesEditorProps,
    notesHint,
    notesSyncBadge,
    notesText,
    planNotesSubscriptions,
    savedCopyLabel,
    updatePlanNotes,
} from '../models/plan-notes.model.ts'
import { planCollabQueries } from '../queries/plan-collab.queries.ts'

/**
 * Island: the plan's collaborative notes. Server HTML (and JS off): the
 * saved copy from the notes `<Query>`. With JS, the editor (the kit's
 * collab part, a client-only nested island) wakes when the card is visible
 * and edits the plan room's live `notes` doc; its status comes back as
 * Messages, and the room's `saved` frames refetch the saved copy.
 */
export default function PlanNotesIsland(props: { readonly planId: string }) {
    const [model, send] = createModel({
        init: () => initPlanNotes(props.planId),
        update: updatePlanNotes,
        subscriptions: planNotesSubscriptions,
    })
    return (
        <Card
            title="Plan notes (live)"
            testId="plan-notes-card"
            badge={
                <Badge
                    tone={notesSyncBadge(model()).tone}
                    testId="plan-notes-sync"
                >
                    {notesSyncBadge(model()).label}
                </Badge>
            }
        >
            <Query
                query={planCollabQueries.notes}
                input={props.planId}
                pending={<Spinner label="Loading the notes..." />}
                ok={(notes) => (
                    <Stack gap="sm">
                        <Text variant="muted">{notesHint(model())}</Text>
                        <Island
                            wake="visible"
                            load={() =>
                                import('./plan-notes-editor-island.lazy.tsx')
                            }
                            props={notesEditorProps(model())}
                            send={send}
                            fallback={
                                <Text testId="plan-notes-text">
                                    {notesText(notes)}
                                </Text>
                            }
                        />
                        <Text variant="muted" testId="plan-notes-saved">
                            {savedCopyLabel(notes)}
                        </Text>
                    </Stack>
                )}
            />
        </Card>
    )
}
