import { rateLimit } from '@alecsibilia/ui-kit/server'

import { resources } from '../../resources.ts'

/*
 * Sign-in rate limit: the Workers Rate Limiting binding `SIGN_IN_LIMIT`
 * (`rateLimits` in `src/resources.ts`). Every `signIn` call counts once for
 * its client, keyed by `CF-Connecting-IP`; over the limit, `signIn` fails
 * with the kit's typed `RateLimited` before it writes anything. Approximate
 * and per Cloudflare location: enough to stop a script filling D1 with demo
 * users, not an exact quota.
 */

/** The client key for a client IP (`local` under `vite dev`). */
export function signInLimitKey(client_ip: string): string {
    return `sign-in:${client_ip}`
}

/** Counts this sign-in; fails with `RateLimited` when the client is over the limit. */
export const checkSignInLimit = rateLimit({
    binding: 'SIGN_IN_LIMIT',
    key: signInLimitKey,
    period: resources.rateLimits.SIGN_IN_LIMIT.period,
    message:
        'Too many sign-ins from this network. Wait a minute and try again.',
})
