import { createMutationRegistry } from '@alecsibilia/ui-kit/logic'

import { planCollabQueries } from '../queries/plan-collab.queries.ts'
import { invitePlanMember } from '../server/functions/plan-collab.server.ts'

/**
 * Plan membership writes. `invite` changes who may edit the plan's notes
 * (the room asks `authorize(…, "edit")` on every upgrade). The inviter's
 * own access may change too (inviting claims an unowned plan), so the kit
 * reopens this tab's room sockets after it (`changesAccess`). The invitee's
 * open editors pick it up when their sockets next connect.
 */
export const planCollabMutations = createMutationRegistry({
    id: 'planCollab',
    mutations: {
        invite: {
            run: invitePlanMember,
            invalidates: [planCollabQueries.members],
            changesAccess: true,
        },
    },
})
