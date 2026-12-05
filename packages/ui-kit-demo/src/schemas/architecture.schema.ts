import type {
    PlainTaggedError,
    ValidationFailed,
} from '@alecsibilia/ui-kit/server'
import { Schema } from 'effect'

/*
 * Wire shapes of the architecture workbench's feedback (`submitArchitectureFeedback`),
 * also the R2 feedback JSON (`feedback/latest.json` + an archive copy).
 */

export const FeedbackCommentSchema = Schema.Struct({
    snippet_id: Schema.String,
    filename: Schema.String,
    line: Schema.Int,
    text: Schema.String,
})

export const ModifiedSnippetSchema = Schema.Struct({
    snippet_id: Schema.String,
    filename: Schema.String,
    original_code: Schema.String,
    edited_code: Schema.String,
})

export const SubmitFeedbackInputSchema = Schema.Struct({
    notes: Schema.String,
    feedback_comments: Schema.Array(FeedbackCommentSchema),
    modified_snippets: Schema.Array(ModifiedSnippetSchema),
})

export const SubmitFeedbackReceiptSchema = Schema.Struct({
    /** Epoch ms. */
    submitted_at: Schema.Number,
    latest_path: Schema.String,
    archive_path: Schema.String,
    comment_count: Schema.Int,
    modified_count: Schema.Int,
})

export class FeedbackWriteError extends Schema.TaggedError<FeedbackWriteError>()(
    'FeedbackWriteError',
    {
        message: Schema.String,
    }
) {}

export type FeedbackComment = typeof FeedbackCommentSchema.Type
export type ModifiedSnippet = typeof ModifiedSnippetSchema.Type
export type SubmitFeedbackInput = typeof SubmitFeedbackInputSchema.Type
export type SubmitFeedbackReceipt = typeof SubmitFeedbackReceiptSchema.Type
export type FeedbackSubmitError = PlainTaggedError<
    ValidationFailed | FeedbackWriteError
>
