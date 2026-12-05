import { Effect } from 'effect'

import { Bindings } from './bindings.ts'
import { RateLimited } from './errors.ts'
import { RequestInfo } from './request-info.ts'

import type { RateLimitBinding } from '../logic/resources.ts'

/*
 * Rate limits over a Workers Rate Limiting binding (declared in the
 * resource declaration's `rateLimits`). What the binding is
 * (developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/):
 * approximate and per Cloudflare location, a period of 10 or 60 s only.
 * Locally Miniflare emulates it; `vite dev` sends no `CF-Connecting-IP`, so
 * every local request shares the client key `local`.
 */

/** What `rateLimit` needs: which binding, how to key a client, and what to tell it. */
export interface RateLimitSpec {
    /** The binding's name in the resource declaration's `rateLimits`. */
    readonly binding: string
    /** The key for a client (`client_ip` is `local` without `CF-Connecting-IP`). */
    readonly key: (client_ip: string) => string
    /** The binding's period, told to the client as `retry_after_sec`. */
    readonly period: number
    readonly message: string
}

/**
 * Counts this call against the limit and fails with `RateLimited` when the
 * client is over it. A missing binding is a defect (`Unexpected`).
 *
 * @example
 * ```ts
 * yield* rateLimit({
 *     binding: 'SIGN_IN_LIMIT',
 *     key: (ip) => `sign-in:${ip}`,
 *     period: 60,
 *     message: 'Too many sign-ins from this network.',
 * })
 * ```
 */
export const rateLimit = (spec: RateLimitSpec) =>
    Effect.gen(function* () {
        const env = yield* Bindings
        const info = yield* RequestInfo
        // `Bindings` checks the binding's kind when it is read.
        const binding = env[spec.binding] as RateLimitBinding
        const key = spec.key(info.client_ip ?? 'local')
        const { success } = yield* Effect.promise(() => binding.limit({ key }))
        if (success) return
        return yield* new RateLimited({
            message: spec.message,
            retry_after_sec: spec.period,
        })
    })
