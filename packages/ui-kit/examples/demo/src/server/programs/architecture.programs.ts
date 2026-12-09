import { decodeInput } from '@alecsibilia/ui-kit/server'
import { Effect } from 'effect'

import { SubmitFeedbackInputSchema } from '../../schemas/architecture.schema.ts'
import { FeedbackStore } from '../services/architecture.services.ts'

/** Stores architecture feedback in R2. */
export const submitArchitectureFeedbackProgram = (raw: unknown) =>
    Effect.gen(function* () {
        const input = yield* decodeInput({
            schema: SubmitFeedbackInputSchema,
            what: 'feedback payload',
        })(raw)
        const store = yield* FeedbackStore
        return yield* store.save(input)
    })
