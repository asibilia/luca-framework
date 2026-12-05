import { createQueryRegistry } from '@alecsibilia/ui-kit/logic'

import {
    loadPlanMembers,
    loadPlanNotes,
} from '../server/functions/plan-collab.server.ts'

/** Plan collaboration reads (`"planCollab/<name>"`). */
export const planCollabQueries = createQueryRegistry('planCollab', {
    members: loadPlanMembers,
    notes: loadPlanNotes,
})
