import type { DocRef } from '@alecsibilia/ui-kit/live'
import {
    matchTag,
    refetch,
    roomSaved,
    type CollabStatusChanged,
    type RefetchCommand,
    type Subscription,
} from '@alecsibilia/ui-kit/logic'

import { planNotesDoc, planRoom } from '../live-rooms.ts'
import type { planCollabQueries } from '../queries/plan-collab.queries.ts'
import type { PlanNotes } from '../schemas/plan-collab.schema.ts'

/**
 * The plan notes card. The collaborative document lives in the kit's
 * collab part (a Yjs doc inside the editor island: an external store the
 * model never holds). The model keeps only what the card decides on:
 *
 * - the editor's status, reported by the kit as `CollabStatusChanged`
 *   Messages (`Connecting | Synced | ReadOnly | Offline`; `Static` until
 *   the editor island wakes);
 * - the room's `saved` frames (`roomSaved` subscription): the room wrote
 *   the doc's text to D1, so the notes `<Query>` (the saved copy: SSR,
 *   JS-off readers, the editor's fallback) refetches.
 */
export const NotesSync = {
    /** No JS yet / the editor island has not woken: the card shows the saved copy. */
    Static: 'Static',
    Connecting: 'Connecting',
    Synced: 'Synced',
    ReadOnly: 'ReadOnly',
    Offline: 'Offline',
} as const
export type NotesSync = (typeof NotesSync)[keyof typeof NotesSync]

export interface PlanNotesModel {
    readonly planId: string
    readonly sync: NotesSync
}

export type PlanNotesMsg =
    | CollabStatusChanged
    | { readonly _tag: 'DocSaved'; readonly doc: string }

export type PlanNotesCommand = RefetchCommand

const planCollabRefetch = refetch<typeof planCollabQueries>('planCollab')

/** The doc this card edits (`LIVE_ROOMS.types.plan.docs`). */
const NOTES_DOC = 'notes'

export function initPlanNotes(planId: string): PlanNotesModel {
    return { planId, sync: NotesSync.Static }
}

export function updatePlanNotes(
    model: PlanNotesModel,
    msg: PlanNotesMsg
): readonly [PlanNotesModel, readonly PlanNotesCommand[]] {
    return matchTag(msg, {
        CollabStatusChanged: ({ status }) => [{ ...model, sync: status }, []],
        DocSaved: ({ doc }) =>
            doc === NOTES_DOC
                ? [
                      model,
                      [
                          planCollabRefetch({
                              name: 'notes',
                              input: model.planId,
                          }),
                      ],
                  ]
                : [model, []],
    })
}

export function planNotesSubscriptions(
    model: PlanNotesModel
): readonly Subscription<PlanNotesMsg>[] {
    return [
        roomSaved({
            room: planRoom(model.planId),
            toMessage: (saved): PlanNotesMsg => ({
                _tag: 'DocSaved',
                doc: saved.doc,
            }),
        }),
    ]
}

// Selectors ------------------------------------------------------------------

/** The editor island's JSON props: which doc of which room. */
export function notesEditorProps(model: PlanNotesModel): {
    readonly doc: DocRef
} {
    return { doc: planNotesDoc(model.planId) }
}

const SYNC_BADGES: {
    readonly [K in NotesSync]: {
        readonly label: string
        readonly tone: 'neutral' | 'info' | 'success' | 'warning'
    }
} = {
    Static: { label: 'Saved copy', tone: 'neutral' },
    Connecting: { label: 'Connecting...', tone: 'info' },
    Synced: { label: 'Live · editing', tone: 'success' },
    ReadOnly: { label: 'Live · read-only', tone: 'info' },
    Offline: { label: 'Offline · edits kept in this tab', tone: 'warning' },
}

export function notesSyncBadge(model: PlanNotesModel) {
    return SYNC_BADGES[model.sync]
}

const HINTS: { readonly [K in NotesSync]: string } = {
    Static: 'The notes as last saved. The live editor loads with JavaScript.',
    Connecting: "Connecting to the plan's room...",
    Synced: 'Everyone editing this plan sees the same text as you type.',
    ReadOnly:
        "Read-only: the plan's owner and invited members edit. Sign in and ask the owner to invite you.",
    Offline:
        'Connection lost. Your edits stay in this tab and merge when it reconnects.',
}

export function notesHint(model: PlanNotesModel): string {
    return HINTS[model.sync]
}

/** The saved copy (SSR, no JS, and the editor's fallback). */
export function notesText(notes: PlanNotes): string {
    return notes.text === '' ? 'No notes yet.' : notes.text
}

/** How much the saved copy holds (refetched after each `saved` frame). */
export function savedCopyLabel(notes: PlanNotes): string {
    const n = notes.text.length
    return n === 1 ? 'Saved copy: 1 character' : `Saved copy: ${n} characters`
}
