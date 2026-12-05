import { matchTag } from '@alecsibilia/ui-kit/logic'
import type { Selection } from '@alecsibilia/ui-kit/ui'

import {
    type ArchitectureModel,
    type ArchStep,
    type SubmitState,
} from './architecture.model.ts'

import {
    LayerCategory,
    type ArchitectureStepSpec,
    type SnippetSpec,
} from '../lib/architecture-content.ts'
import { extractFeedbackComments } from '../lib/architecture-extract-snippet.ts'
import type { FeedbackComment } from '../schemas/architecture.schema.ts'

/**
 * The /architecture workbench's selectors: badges, labels, the step strip
 * and the review lists, so its JSX only reads.
 */

// Selectors for the architecture page (its JSX makes no decisions).
// ---------------------------------------------------------------------------

export interface ArchBadgeView {
    readonly label: string
    readonly tone:
        | 'neutral'
        | 'info'
        | 'success'
        | 'danger'
        | 'warning'
        | 'violet'
}

export function layerTone(layer: LayerCategory): ArchBadgeView['tone'] {
    switch (layer) {
        case LayerCategory.Streaming:
            return 'info'
        case LayerCategory.Logic:
            return 'violet'
        case LayerCategory.ClosedUI:
            return 'success'
        case LayerCategory.Server:
            return 'warning'
        case LayerCategory.Islands:
            return 'info'
    }
}

export function submitStatusBadge(submitState: SubmitState): ArchBadgeView {
    return matchTag(submitState, {
        Idle: () => ({ label: 'Ready to submit', tone: 'neutral' as const }),
        Submitting: () => ({
            label: 'Writing feedback...',
            tone: 'info' as const,
        }),
        Submitted: (s) => ({
            label: `Saved (${s.receipt.comment_count} comments)`,
            tone: 'success' as const,
        }),
        Failed: () => ({ label: 'Submit failed', tone: 'danger' as const }),
    })
}

/** The snippet's current code: the local draft if any, else the original. */
export function currentSnippetCode(
    drafts: Readonly<Record<string, string>>,
    snippet: SnippetSpec
): string {
    return drafts[snippet.id] ?? snippet.code
}

export function isSnippetModified(
    drafts: Readonly<Record<string, string>>,
    snippet: SnippetSpec
): boolean {
    const draft = drafts[snippet.id]
    return draft !== undefined && draft !== snippet.code
}

export function snippetFeedbackCount(
    drafts: Readonly<Record<string, string>>,
    snippet: SnippetSpec
): number {
    return extractFeedbackComments(
        currentSnippetCode(drafts, snippet),
        snippet.id,
        snippet.filename,
        snippet.startLine
    ).length
}

export function nextStepButtonLabel(
    stepIndex: number,
    totalSnippets: number
): string {
    return stepIndex + 1 < totalSnippets ? 'Next →' : 'Review & Submit →'
}

export function isSubmitting(model: ArchitectureModel): boolean {
    return model.submitState._tag === 'Submitting'
}

export function submitButtonLabel(model: ArchitectureModel): string {
    return isSubmitting(model) ? 'Submitting...' : 'Submit Feedback'
}

export function reviewCountTone(
    commentCount: number,
    modifiedCount: number
): 'warning' | 'neutral' {
    return commentCount > 0 || modifiedCount > 0 ? 'warning' : 'neutral'
}

export function stepLabel(step: ArchStep, totalSnippets: number): string {
    return matchTag(step, {
        Overview: () => `Overview · 0 / ${totalSnippets}`,
        Snippet: ({ index }) => `Step ${index + 1} of ${totalSnippets}`,
        Review: () => 'Review & Submit',
    })
}

/** The step spec at `index`, clamped into range (the model keeps it in range). */
export function stepAt(
    steps: readonly ArchitectureStepSpec[],
    index: number
): ArchitectureStepSpec {
    const clamped = Math.min(Math.max(index, 0), steps.length - 1)
    return steps[clamped]!
}

/** Title of the active snippet card: `Step 3 of 17 · <title>`. */
export function stepCardTitle(
    index: number,
    totalSnippets: number,
    title: string
): string {
    return `Step ${index + 1} of ${totalSnippets} · ${title}`
}

export function isFirstStep(model: ArchitectureModel): boolean {
    return model.step._tag === 'Overview'
}

export function isReviewStep(model: ArchitectureModel): boolean {
    return model.step._tag === 'Review'
}

function selectedIf(condition: boolean): Selection {
    return condition ? 'Active' : 'Inactive'
}

export interface StepStripEntry {
    readonly id: string
    readonly label: string
    readonly active: Selection
    readonly feedbackCount: number
    readonly testId: string
    /** The step a click selects (sent as `StepSelected`). */
    readonly step: ArchStep
}

/**
 * The step strip: Overview, one pill per snippet (with its feedback count),
 * Review. Fresh objects on every call; `<StepStrip>` keys them by `id`, so
 * pills stay mounted across step changes and snippet edits.
 */
export function stepStripItems(
    model: ArchitectureModel,
    steps: readonly ArchitectureStepSpec[],
    totalComments: number
): readonly StepStripEntry[] {
    const current = model.step
    const snippetItems = steps.map((spec, index): StepStripEntry => ({
        id: spec.id,
        label: spec.shortLabel,
        active: selectedIf(
            current._tag === 'Snippet' && current.index === index
        ),
        feedbackCount: snippetFeedbackCount(model.drafts, spec.snippet),
        testId: `step-snippet-${index + 1}`,
        step: { _tag: 'Snippet', index },
    }))
    return [
        {
            id: 'overview',
            label: 'Overview',
            active: selectedIf(current._tag === 'Overview'),
            feedbackCount: 0,
            testId: 'step-overview',
            step: { _tag: 'Overview' },
        },
        ...snippetItems,
        {
            id: 'review',
            label: 'Review & Submit',
            active: selectedIf(current._tag === 'Review'),
            feedbackCount: totalComments,
            testId: 'step-review',
            step: { _tag: 'Review' },
        },
    ]
}

export interface FeedbackListEntry {
    readonly id: string
    readonly location: string
    readonly text: string
    readonly snippetId: string
}

/** Review list entries for every `// FEEDBACK:` comment (click jumps to its snippet). */
export function feedbackListItems(
    comments: readonly FeedbackComment[]
): readonly FeedbackListEntry[] {
    return comments.map((c, idx) => ({
        id: `${c.snippet_id}:${c.line}:${idx}`,
        location: `${c.filename}:${c.line}`,
        text: c.text,
        snippetId: c.snippet_id,
    }))
}
