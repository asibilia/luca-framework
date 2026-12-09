import { CollabText } from '@alecsibilia/ui-kit/elements/editor'
import type { DocRef } from '@alecsibilia/ui-kit/live'
import type { IslandComponentProps } from '@alecsibilia/ui-kit/view'

import type { PlanNotesMsg } from '../models/plan-notes.model.ts'

/** JSON props: the doc to edit. */
export interface PlanNotesEditorProps {
    readonly doc: DocRef
}

/**
 * Client-only nested island: the kit's collab part over the plan's `notes`
 * doc. JSON props in, `CollabStatusChanged` Messages out (to the notes
 * card's model); the Yjs doc stays inside the kit part.
 */
export default function PlanNotesEditorIsland(
    props: IslandComponentProps<PlanNotesEditorProps, PlanNotesMsg>
) {
    return (
        <CollabText
            doc={props.doc}
            send={props.send}
            label="Plan notes"
            placeholder="Write plan notes together..."
            readOnlyPlaceholder="No notes yet."
            testId="plan-notes-editor"
        />
    )
}
