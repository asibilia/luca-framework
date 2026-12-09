import { createMutationRegistry } from '@alecsibilia/ui-kit/logic'

import { submitArchitectureFeedback } from '../server/functions/architecture.server.ts'

/**
 * The architecture page's writes. Submitting feedback makes no query stale
 * (the page reads only static snippet content), so `invalidates` is empty.
 */
export const architectureMutations = createMutationRegistry({
    id: 'architecture',
    mutations: {
        submitFeedback: { run: submitArchitectureFeedback, invalidates: [] },
    },
})
