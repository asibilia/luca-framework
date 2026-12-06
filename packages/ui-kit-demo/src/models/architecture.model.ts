import {
    matchTag,
    readStorage,
    scrollToTop,
    writeStorage,
    type ResultValue,
    type ScrollToTopCommand,
    type StorageReadCommand,
    type StorageWriteCommand,
    type UnexpectedQueryError,
} from '@alecsibilia/ui-kit/logic'

import {
    LayerCategory,
    type ArchitectureContent,
    type ArchitectureStepSpec,
    type ControlMapRow,
    type SnippetSpec,
} from '../lib/architecture-content.ts'
import { extractFeedbackComments } from '../lib/architecture-extract-snippet.ts'
import type {
    FeedbackSubmitError,
    FeedbackComment,
    ModifiedSnippet,
    SubmitFeedbackInput,
    SubmitFeedbackReceipt,
} from '../schemas/architecture.schema.ts'

export type ArchStep =
    | { readonly _tag: 'Overview' }
    | { readonly _tag: 'Snippet'; readonly index: number }
    | { readonly _tag: 'Review' }

export {
    LayerCategory,
    type ArchitectureContent,
    type ArchitectureStepSpec,
    type ControlMapRow,
    type SnippetSpec,
} from '../lib/architecture-content.ts'

/** A row of the Review step's "Modified Snippets" table. */
export type ModifiedSnippetRow = ModifiedSnippet

export type SubmitState =
    | { readonly _tag: 'Idle' }
    | { readonly _tag: 'Submitting' }
    | { readonly _tag: 'Submitted'; readonly receipt: SubmitFeedbackReceipt }
    | { readonly _tag: 'Failed'; readonly message: string }

export type ArchToastState =
    | { readonly _tag: 'Hidden' }
    | { readonly _tag: 'Saved'; readonly message: string }
    | { readonly _tag: 'Error'; readonly message: string }

export interface ArchitectureModel {
    readonly step: ArchStep
    readonly drafts: Readonly<Record<string, string>>
    readonly notes: string
    readonly submitState: SubmitState
    readonly toast: ArchToastState
}

export type ArchitectureMsg =
    | {
          /** Init Command result: the stored draft / notes keys that hold a value. */
          readonly _tag: 'LocalDraftsRead'
          readonly values: Readonly<Record<string, string>>
      }
    | { readonly _tag: 'NextStep'; readonly totalSnippets: number }
    | { readonly _tag: 'PrevStep'; readonly totalSnippets: number }
    | {
          readonly _tag: 'StepSelected'
          readonly step: ArchStep
          readonly totalSnippets: number
      }
    | {
          readonly _tag: 'JumpedToSnippet'
          readonly snippetId: string
          readonly snippets: readonly SnippetSpec[]
      }
    | {
          readonly _tag: 'SnippetEdited'
          readonly snippetId: string
          readonly code: string
          readonly originalCode: string
      }
    | { readonly _tag: 'SnippetReset'; readonly snippetId: string }
    | { readonly _tag: 'NotesChanged'; readonly notes: string }
    | {
          readonly _tag: 'SubmitRequested'
          readonly snippets: readonly SnippetSpec[]
      }
    | {
          /** The `submitFeedback` mutation's result, undecided: `update` decides. */
          readonly _tag: 'SubmitFinished'
          readonly result: ResultValue<
              SubmitFeedbackReceipt,
              FeedbackSubmitError | UnexpectedQueryError
          >
      }
    | { readonly _tag: 'ToastDismissed' }

/** App Commands (handlers in `architecture.commands.ts`) plus the kit Commands this model uses. */
export type ArchitectureCommand =
    | { readonly _tag: 'SubmitFeedback'; readonly payload: SubmitFeedbackInput }
    | { readonly _tag: 'DebounceToastClear'; readonly delayMs: number }
    | { readonly _tag: 'CancelToastClear' }
    | StorageReadCommand<ArchitectureMsg>
    | StorageWriteCommand
    | ScrollToTopCommand

// v17 key namespace: snippet text changed (page transitions: the route
// table's navigation / speculate / presence, the client navigation and
// islands snippets, the new page transitions step), so drafts from v16
// would diff against stale originals.
export const DRAFT_KEY_PREFIX = 'solid-effect-spike:arch-drafts:v18:'
export const NOTES_KEY = 'solid-effect-spike:arch-notes:v17'

export function draftStorageKey(snippetId: string): string {
    return `${DRAFT_KEY_PREFIX}${snippetId}`
}

/** The `StorageRead` reply (module-level, so Commands compare equal in tests). */
export function localDraftsRead(
    values: Readonly<Record<string, string>>
): ArchitectureMsg {
    return { _tag: 'LocalDraftsRead', values }
}

export const ARCH_TOAST_CLEAR_MS = 4500

export const initialArchitectureModel: ArchitectureModel = {
    step: { _tag: 'Overview' },
    drafts: {},
    notes: '',
    submitState: { _tag: 'Idle' },
    toast: { _tag: 'Hidden' },
}

/**
 * Elm-style `init`: the empty workbench plus one init Command that reads the
 * locally stored drafts and notes (browser storage, not server data). The kit
 * runs it once in the browser after hydration, so the prerendered HTML is
 * always the empty workbench; stored drafts arrive as `LocalDraftsRead`.
 */
export function initArchitecture(): readonly [
    ArchitectureModel,
    readonly ArchitectureCommand[],
] {
    return [
        initialArchitectureModel,
        [
            readStorage({
                keys: [NOTES_KEY],
                toMessage: localDraftsRead,
                prefixes: [DRAFT_KEY_PREFIX],
            }),
        ],
    ]
}

/** Stored values -> drafts by snippet id (keys outside the draft namespace are ignored). */
function draftsFromStorage(
    values: Readonly<Record<string, string>>
): Record<string, string> {
    const drafts: Record<string, string> = {}
    for (const [key, code] of Object.entries(values)) {
        if (key.startsWith(DRAFT_KEY_PREFIX))
            drafts[key.slice(DRAFT_KEY_PREFIX.length)] = code
    }
    return drafts
}

function submitSucceeded(
    model: ArchitectureModel,
    receipt: SubmitFeedbackReceipt
): readonly [ArchitectureModel, readonly ArchitectureCommand[]] {
    return [
        {
            ...model,
            submitState: { _tag: 'Submitted', receipt },
            toast: {
                _tag: 'Saved',
                message: `Saved to ${receipt.latest_path} — tell the agent you sent feedback!`,
            },
        },
        [{ _tag: 'DebounceToastClear', delayMs: ARCH_TOAST_CLEAR_MS }],
    ]
}

function submitFailed(
    model: ArchitectureModel,
    error: FeedbackSubmitError | UnexpectedQueryError
): readonly [ArchitectureModel, readonly ArchitectureCommand[]] {
    const message: string = matchTag(error, {
        ValidationFailed: (e) => e.message,
        FeedbackWriteError: (e) => e.message,
        Unexpected: (e) => e.message,
    })
    return [
        {
            ...model,
            submitState: { _tag: 'Failed', message },
            toast: { _tag: 'Error', message },
        },
        [{ _tag: 'DebounceToastClear', delayMs: ARCH_TOAST_CLEAR_MS }],
    ]
}

export function collectFeedbackComments(
    snippets: readonly SnippetSpec[],
    drafts: Readonly<Record<string, string>>
): readonly FeedbackComment[] {
    const all: FeedbackComment[] = []
    for (const snippet of snippets) {
        const current = drafts[snippet.id] ?? snippet.code
        all.push(
            ...extractFeedbackComments(
                current,
                snippet.id,
                snippet.filename,
                snippet.startLine
            )
        )
    }
    return all
}

export function collectModifiedSnippets(
    snippets: readonly SnippetSpec[],
    drafts: Readonly<Record<string, string>>
): readonly ModifiedSnippet[] {
    const modified: ModifiedSnippet[] = []
    for (const snippet of snippets) {
        const edited = drafts[snippet.id]
        if (edited !== undefined && edited !== snippet.code) {
            modified.push({
                snippet_id: snippet.id,
                filename: snippet.filename,
                original_code: snippet.code,
                edited_code: edited,
            })
        }
    }
    return modified
}

function clampSnippetStep(step: ArchStep, totalSnippets: number): ArchStep {
    if (step._tag !== 'Snippet') return step
    if (totalSnippets <= 0) return { _tag: 'Overview' }
    const clamped = Math.min(Math.max(step.index, 0), totalSnippets - 1)
    return { _tag: 'Snippet', index: clamped }
}

function sameStep(a: ArchStep, b: ArchStep): boolean {
    if (a._tag !== b._tag) return false
    if (a._tag === 'Snippet' && b._tag === 'Snippet') return a.index === b.index
    return true
}

export function updateArchitecture(
    model: ArchitectureModel,
    msg: ArchitectureMsg
): readonly [ArchitectureModel, readonly ArchitectureCommand[]] {
    return matchTag(msg, {
        LocalDraftsRead: ({ values }) => [
            {
                ...model,
                // Edits made before the read landed win over stored ones.
                drafts: { ...draftsFromStorage(values), ...model.drafts },
                notes:
                    model.notes.length > 0
                        ? model.notes
                        : (values[NOTES_KEY] ?? ''),
            },
            [],
        ],

        NextStep: ({ totalSnippets }) => {
            const next: ArchStep = matchTag(model.step, {
                Overview: () =>
                    totalSnippets > 0
                        ? { _tag: 'Snippet', index: 0 }
                        : { _tag: 'Review' },
                Snippet: ({ index }) =>
                    index + 1 < totalSnippets
                        ? { _tag: 'Snippet', index: index + 1 }
                        : { _tag: 'Review' },
                Review: () => ({ _tag: 'Review' }),
            })
            if (sameStep(model.step, next)) return [model, []]
            return [{ ...model, step: next }, [scrollToTop()]]
        },

        PrevStep: ({ totalSnippets }) => {
            const prev: ArchStep = matchTag(model.step, {
                Overview: () => ({ _tag: 'Overview' }),
                Snippet: ({ index }) =>
                    index > 0
                        ? { _tag: 'Snippet', index: index - 1 }
                        : { _tag: 'Overview' },
                Review: () =>
                    totalSnippets > 0
                        ? { _tag: 'Snippet', index: totalSnippets - 1 }
                        : { _tag: 'Overview' },
            })
            if (sameStep(model.step, prev)) return [model, []]
            return [{ ...model, step: prev }, [scrollToTop()]]
        },

        StepSelected: ({ step, totalSnippets }) => {
            const next = clampSnippetStep(step, totalSnippets)
            if (sameStep(model.step, next)) return [model, []]
            return [{ ...model, step: next }, [scrollToTop()]]
        },

        JumpedToSnippet: ({ snippetId, snippets }) => {
            const idx = snippets.findIndex((s) => s.id === snippetId)
            if (idx < 0) return [model, []]
            const next: ArchStep = { _tag: 'Snippet', index: idx }
            if (sameStep(model.step, next)) return [model, []]
            return [{ ...model, step: next }, [scrollToTop()]]
        },

        SnippetEdited: ({ snippetId, code, originalCode }) => {
            if (code === originalCode) {
                if (!(snippetId in model.drafts)) return [model, []]
                const nextDrafts = { ...model.drafts }
                delete nextDrafts[snippetId]
                return [
                    { ...model, drafts: nextDrafts },
                    [
                        writeStorage({
                            key: draftStorageKey(snippetId),
                            value: null,
                        }),
                    ],
                ]
            }
            if (model.drafts[snippetId] === code) return [model, []]
            return [
                { ...model, drafts: { ...model.drafts, [snippetId]: code } },
                [
                    writeStorage({
                        key: draftStorageKey(snippetId),
                        value: code,
                    }),
                ],
            ]
        },

        SnippetReset: ({ snippetId }) => {
            if (!(snippetId in model.drafts)) return [model, []]
            const nextDrafts = { ...model.drafts }
            delete nextDrafts[snippetId]
            return [
                { ...model, drafts: nextDrafts },
                [
                    writeStorage({
                        key: draftStorageKey(snippetId),
                        value: null,
                    }),
                ],
            ]
        },

        NotesChanged: ({ notes }) => {
            if (model.notes === notes) return [model, []]
            return [
                { ...model, notes },
                [
                    writeStorage({
                        key: NOTES_KEY,
                        value: notes.length === 0 ? null : notes,
                    }),
                ],
            ]
        },

        SubmitRequested: ({ snippets }) => {
            if (model.submitState._tag === 'Submitting') return [model, []]

            const feedbackComments = collectFeedbackComments(
                snippets,
                model.drafts
            )
            const modifiedSnippets = collectModifiedSnippets(
                snippets,
                model.drafts
            )
            const trimmedNotes = model.notes.trim()

            if (
                feedbackComments.length === 0 &&
                modifiedSnippets.length === 0 &&
                trimmedNotes.length === 0
            ) {
                return [
                    {
                        ...model,
                        toast: {
                            _tag: 'Error',
                            message:
                                'Add a // FEEDBACK: comment, edit a snippet, or write a note before submitting.',
                        },
                    },
                    [
                        {
                            _tag: 'DebounceToastClear',
                            delayMs: ARCH_TOAST_CLEAR_MS,
                        },
                    ],
                ]
            }

            return [
                { ...model, submitState: { _tag: 'Submitting' } },
                [
                    {
                        _tag: 'SubmitFeedback',
                        payload: {
                            notes: trimmedNotes,
                            feedback_comments: feedbackComments,
                            modified_snippets: modifiedSnippets,
                        },
                    },
                ],
            ]
        },

        SubmitFinished: ({ result }) =>
            result._tag === 'Ok'
                ? submitSucceeded(model, result.value)
                : submitFailed(model, result.error),

        ToastDismissed: () => {
            if (model.toast._tag === 'Hidden') return [model, []]
            return [
                { ...model, toast: { _tag: 'Hidden' } },
                [{ _tag: 'CancelToastClear' }],
            ]
        },
    })
}

// ---------------------------------------------------------------------------

export * from './architecture-view.model.ts'
