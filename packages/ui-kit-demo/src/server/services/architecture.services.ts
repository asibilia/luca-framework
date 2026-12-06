import type { Bindings } from '@alecsibilia/ui-kit/server'
import { Clock, Context, Effect, Layer } from 'effect'

import {
    FeedbackWriteError,
    type SubmitFeedbackInput,
    type SubmitFeedbackReceipt,
} from '../../schemas/architecture.schema.ts'
import { appEnv } from '../bindings.ts'

// ---------------------------------------------------------------------------
// FeedbackStore: feedback documents in R2.
// ---------------------------------------------------------------------------

/** R2 keys the feedback Layer writes (the receipt reports them). */
export const FEEDBACK_LATEST_KEY = 'feedback/latest.json'
export const feedbackArchiveKey = (stamp: string) => `feedback/${stamp}.json`

interface FeedbackStoreShape {
    readonly save: (
        input: SubmitFeedbackInput
    ) => Effect.Effect<SubmitFeedbackReceipt, FeedbackWriteError, Bindings>
}

/**
 * `feedback/<stamp>.json` and a copy at `feedback/latest.json`. Locally,
 * `bun run feedback:pull` copies them out of wrangler's local R2.
 */
const saveFeedback = Effect.fn('FeedbackStore.save')(function* (
    input: SubmitFeedbackInput
) {
    const { FEEDBACK } = yield* appEnv
    const now = yield* Clock.currentTimeMillis
    const submittedAtIso = new Date(now).toISOString()
    const archiveKey = feedbackArchiveKey(submittedAtIso.replace(/[:.]/g, '-'))
    const document = JSON.stringify(
        {
            submitted_at: submittedAtIso,
            notes: input.notes,
            feedback_comments: input.feedback_comments,
            modified_snippets: input.modified_snippets,
        },
        null,
        2
    )
    const options = { httpMetadata: { contentType: 'application/json' } }

    yield* Effect.tryPromise({
        try: () =>
            Promise.all([
                FEEDBACK.put(archiveKey, document, options),
                FEEDBACK.put(FEEDBACK_LATEST_KEY, document, options),
            ]),
        catch: (error) =>
            new FeedbackWriteError({
                message: `Failed writing feedback to R2: ${
                    error instanceof Error ? error.message : String(error)
                }`,
            }),
    })

    return {
        submitted_at: now,
        latest_path: FEEDBACK_LATEST_KEY,
        archive_path: archiveKey,
        comment_count: input.feedback_comments.length,
        modified_count: input.modified_snippets.length,
    }
})

export class FeedbackStore extends Context.Service<
    FeedbackStore,
    FeedbackStoreShape
>()('@luca/ui-kit-demo/server/FeedbackStore') {
    static readonly layer = Layer.succeed(FeedbackStore, { save: saveFeedback })
}
