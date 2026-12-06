import { createMutationRegistry } from '@alecsibilia/ui-kit/logic'

import { accountQueries } from '../queries/account.queries.ts'
import {
    signIn,
    signOut,
    updateDisplayName,
} from '../server/functions/account.server.ts'

/**
 * The account feature's writes. Each is also a no-JS form action
 * (`<form method="post" action={fn.url}>`; see `formActionHandler` in
 * `@alecsibilia/ui-kit/server`). Signing in or out changes who is looking, so both
 * refetch the viewer and the account, and reopen live rooms
 * (`changesAccess`) here and in this origin's other tabs.
 */
export const accountMutations = createMutationRegistry({
    id: 'account',
    mutations: {
        signIn: {
            run: signIn,
            invalidates: [accountQueries.viewer, accountQueries.account],
            changesAccess: true,
        },
        signOut: {
            run: signOut,
            invalidates: [accountQueries.viewer, accountQueries.account],
            changesAccess: true,
        },
        updateDisplayName: {
            run: updateDisplayName,
            invalidates: [accountQueries.viewer, accountQueries.account],
            // The name shows in live rooms (presence, cursors, carets).
            changesAccess: true,
        },
    },
})
