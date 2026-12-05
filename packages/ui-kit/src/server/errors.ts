import { Schema } from 'effect'

/**
 * The kit's tagged errors: what kit plumbing fails with, and what server
 * functions return for the common cases. They cross the wire as plain
 * tagged JSON (`runEffectResult`); the browser types them with the plain
 * shapes in `@alecsibilia/ui-kit/logic` (`ValidationFailedError`, ...).
 * Keys are `snake_case` (wire keys).
 */

/** One field's problem: `field` is the input key (`""` for the input as a whole). */
export const FieldErrorSchema = Schema.Struct({
    field: Schema.String,
    message: Schema.String,
})

/**
 * A server function's input did not decode (`decodeInput`). `field_errors`
 * lists each problem by field (a `<Form>` shows them next to its inputs);
 * `message` is the whole thing in one line.
 */
export class ValidationFailed extends Schema.TaggedError<ValidationFailed>()(
    'ValidationFailed',
    {
        message: Schema.String,
        field_errors: Schema.Array(FieldErrorSchema),
    }
) {}

/**
 * The request has no valid session (none, expired, or signed out): what
 * `sessions.require` fails with. Protected pages never render without one
 * (the Worker redirects to sign-in first).
 */
export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
    'Unauthorized',
    { message: Schema.String }
) {}

/** Over a Workers Rate Limiting binding's limit (`rateLimit`); try again after `retry_after_sec`. */
export class RateLimited extends Schema.TaggedError<RateLimited>()(
    'RateLimited',
    {
        message: Schema.String,
        retry_after_sec: Schema.Number,
    }
) {}
