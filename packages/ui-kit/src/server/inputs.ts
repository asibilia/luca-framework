import { Effect, Schema, SchemaIssue } from 'effect'

import { ValidationFailed } from './errors.ts'
import { formBodyOf } from './form-actions.ts'

/**
 * Decoding a server function's raw argument. Every `"use server"` export is
 * a public HTTP endpoint, so it decodes its input with Effect Schema first;
 * a failure becomes `ValidationFailed`.
 */

/**
 * Functions that take no argument still decode it: `undefined` from a
 * scripted call, or a no-JS form post's fields (only reserved `_` fields,
 * so an empty object).
 */
export const NoInput = Schema.UndefinedOr(Schema.Struct({}))

/** A short slug id (1 to 64 characters): keeps a hostile caller's payload small. */
export const IdInput = Schema.String.check(Schema.isBetweenLength(1, 64))

/**
 * Form fields the kit's `<Form>` adds for the no-JS protocol (see
 * `form-actions.ts`). They steer the redirect and are never part of a
 * mutation's input.
 */
export const RESERVED_FORM_FIELD_PREFIX = '_'

/**
 * A no-JS form post's body (`URLSearchParams` or `FormData`) as the plain object the input schema
 * decodes: one key per field name (a repeated name becomes an array of its
 * values), files dropped, reserved `_`-prefixed fields left out. Anything
 * that is not `FormData` passes through unchanged (scripted calls send the
 * input object itself).
 */
export function formInput(raw: unknown): unknown {
    const body = formBodyOf(raw)
    if (!body) return raw
    const fields: Record<string, string | string[]> = {}
    for (const [name, value] of body.entries()) {
        if (
            typeof value !== 'string' ||
            name.startsWith(RESERVED_FORM_FIELD_PREFIX)
        )
            continue
        const seen = fields[name]
        if (seen === undefined) fields[name] = value
        else
            fields[name] = Array.isArray(seen)
                ? [...seen, value]
                : [seen, value]
    }
    return fields
}

const standardIssues = SchemaIssue.makeFormatterStandardSchemaV1()

/** A schema issue as `ValidationFailed.field_errors` (path joined with `.`; `""` for the root). */
export function fieldErrorsOf(
    issue: SchemaIssue.Issue
): ValidationFailed['field_errors'] {
    return standardIssues(issue).issues.map((entry) => ({
        field: (entry.path ?? [])
            .map((segment) =>
                String(typeof segment === 'object' ? segment.key : segment)
            )
            .join('.'),
        message: entry.message,
    }))
}

/**
 * Decodes a server function's raw argument with `schema`, failing with
 * `ValidationFailed` (named after `what`, every problem listed by field)
 * instead of a `SchemaError`. A no-JS form post's `FormData` is turned into
 * a plain object first (`formInput`), so one schema serves both the
 * scripted call and the form.
 *
 * @example
 * ```ts
 * const tick = yield* decodeInput({ schema: LoadLiveFeedInput, what: "live feed tick" })(raw);
 * // a bad form post: ValidationFailed { field_errors: [{ field: "display_name", message: "Use 2 to 32 characters." }] }
 * ```
 */
export const decodeInput =
    <S extends Schema.Decoder<unknown>>({
        schema,
        what,
    }: {
        readonly schema: S
        readonly what: string
    }) =>
    (raw: unknown): Effect.Effect<S['Type'], ValidationFailed> =>
        Schema.decodeUnknownEffect(schema)(formInput(raw), {
            errors: 'all',
        }).pipe(
            Effect.mapError(
                (error) =>
                    new ValidationFailed({
                        message: `Invalid ${what}: ${error.message}`,
                        field_errors: fieldErrorsOf(error.issue),
                    })
            )
        )
