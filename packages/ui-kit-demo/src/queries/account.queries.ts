import { createQueryRegistry } from '@alecsibilia/ui-kit/logic'

import { loadAccount, loadViewer } from '../server/functions/account.server.ts'

/**
 * The account feature's reads (`"account/viewer"`, `"account/account"`).
 * Both read the session, so both are `private, no-store` (never cached).
 */
export const accountQueries = createQueryRegistry({
    id: 'account',
    queries: {
        viewer: loadViewer,
        account: loadAccount,
    },
})
