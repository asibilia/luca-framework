/**
 * The plain (wire) shapes of the kit's tagged errors, for browser code and
 * view cases. The server classes are in `@alecsibilia/ui-kit/server`
 * (`ValidationFailed`, `Unauthorized`, `RateLimited`, `EmailNotSent`); a test keeps the two
 * in step.
 */

/** One field's problem, as `ValidationFailed.field_errors` carries it. */
export interface FieldErrorShape {
    readonly field: string
    readonly message: string
}

export interface ValidationFailedError {
    readonly _tag: 'ValidationFailed'
    readonly message: string
    readonly field_errors: readonly FieldErrorShape[]
}

export interface UnauthorizedError {
    readonly _tag: 'Unauthorized'
    readonly message: string
}

export interface EmailNotSentError {
    readonly _tag: 'EmailNotSent'
    readonly message: string
}

export interface RateLimitedError {
    readonly _tag: 'RateLimited'
    readonly message: string
    readonly retry_after_sec: number
}
