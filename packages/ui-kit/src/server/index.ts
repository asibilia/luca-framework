/**
 * `@alecsibilia/ui-kit/server`: server-only helpers (Effect) for an app's
 * server functions, programs and services: running programs, decoding
 * inputs, forms without JS, read caching, sessions, cookies, rate limits
 * and typed bindings.
 *
 * Declares a read server function as GET-able, so its calls are plain
 * cacheable GETs (`/_server?...`), with a POST fallback for oversized
 * argument URLs. Mutations stay plain (POST). Re-exported from Solid's
 * conditional `@solidjs/web/server-functions` entry, so app code keeps to
 * the kit. Needs a function-level `"use server"` inside the wrapped
 * function.
 *
 * @example
 * ```ts
 * export const loadPlan = GET(async (raw: string) => {
 *     'use server'
 *     return runRead({ policy: READ_CACHE.loadPlan, program: getPlanProgram(raw) })
 * })
 * ```
 */
export { GET } from '@solidjs/web/server-functions'

export * from './bindings.ts'
export * from './edge-cache.ts'
export * from './errors.ts'
export * from './form-actions.ts'
export * from './guard.ts'
export * from './inputs.ts'
export * from './mailer.ts'
export * from './one-time.ts'
export * from './rate-limit.ts'
export * from './read-cache.ts'
export * from './request-info.ts'
export * from './request.ts'
export * from './response-cookies.ts'
export * from './run-effect.ts'
export * from './run.ts'
export * from './session.ts'
export { themeCookie } from './theme.ts'
export * from './upload.ts'
export type {
    D1Binding,
    D1Statement,
    DurableObjectNamespaceBinding,
    EnvOf,
    R2Binding,
    RateLimitBinding,
} from '../logic/resources.ts'
