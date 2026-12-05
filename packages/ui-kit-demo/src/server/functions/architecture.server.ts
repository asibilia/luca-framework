import type { ResultValue } from '@alecsibilia/ui-kit/logic'

import type {
    FeedbackSubmitError,
    SubmitFeedbackInput,
    SubmitFeedbackReceipt,
} from '../../schemas/architecture.schema.ts'
import { runApp } from '../layer.ts'
import { submitArchitectureFeedbackProgram } from '../programs/architecture.programs.ts'

/** Stores architecture feedback in R2 (`feedback/latest.json` + archive). */
export async function submitArchitectureFeedback(
    input: SubmitFeedbackInput
): Promise<ResultValue<SubmitFeedbackReceipt, FeedbackSubmitError>> {
    'use server'
    return runApp(submitArchitectureFeedbackProgram(input))
}
