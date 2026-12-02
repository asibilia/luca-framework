import { z } from 'zod'

import { clefUrl } from '../jev/clef-client'
import type { ClefCredentials } from '../jev/clef-client'

/** How much of an error body a failed call keeps. */
const ERROR_SNIPPET_CHARS = 300

/** A Cloudflare v4 error body: `{ success: false, errors: [{ message }] }`. */
const ErrorEnvelopeSchema = z.object({
    errors: z.array(z.object({ message: z.string() })).min(1),
})

/** Workers AI wraps every output as `{ result, success, errors, messages }`. */
const EnvelopeSchema = z.object({ result: z.unknown() })

const parseJson = (text: string): unknown => {
    try {
        return JSON.parse(text)
    } catch {
        return undefined
    }
}

/** Removes the token from any text, so it never lands in output. */
const hideToken = ({ text, token }: { text: string; token: string }): string =>
    text.split(token).join('[token]')

/**
 * POSTs `body` to a Workers AI model and returns the envelope's `result`
 * (or the bare body when it has no envelope). Never throws: a bad status,
 * a timeout, or a non-JSON body come back as `{ ok: false, error }`, and no
 * error text holds the token. Shared by the Clairic and chat clients of the
 * `luca ci-triage` (#814), with the same rules as `jev/clef-client.ts`.
 *
 * @example
 * const reply = await callWorkersAi({ credentials, model: '@cf/openai/gpt-oss-120b', body, signal })
 * if (reply.ok) console.log(reply.result)
 */
export const callWorkersAi = async ({
    credentials,
    model,
    body,
    signal,
}: {
    credentials: ClefCredentials
    model: string
    body: unknown
    signal: AbortSignal
}): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> => {
    const token = credentials.api_token
    try {
        const response = await fetch(
            clefUrl({ account_id: credentials.account_id, model }),
            {
                method: 'POST',
                headers: {
                    authorization: `Bearer ${token}`,
                    'content-type': 'application/json',
                },
                body: JSON.stringify(body),
                signal,
            }
        )
        const text = await response.text()
        const json = parseJson(text)
        if (!response.ok) {
            const envelope = ErrorEnvelopeSchema.safeParse(json)
            const said = envelope.success
                ? envelope.data.errors.map(({ message }) => message).join('; ')
                : text.slice(0, ERROR_SNIPPET_CHARS)
            return {
                ok: false,
                error: hideToken({
                    text: `${model} answered ${response.status}: ${said}`,
                    token,
                }),
            }
        }
        if (json === undefined) {
            return {
                ok: false,
                error: `${model} answered with a body that is not JSON.`,
            }
        }
        const wrapped = EnvelopeSchema.safeParse(json)
        return {
            ok: true,
            result: wrapped.success ? wrapped.data.result : json,
        }
    } catch (error) {
        const timedOut =
            signal.aborted ||
            (error instanceof Error &&
                (error.name === 'AbortError' || error.name === 'TimeoutError'))
        return {
            ok: false,
            error: timedOut
                ? `${model} did not answer in time.`
                : hideToken({
                      text: `${model} call failed: ${String(error)}`,
                      token,
                  }),
        }
    }
}

/** The name Clef and Clairic want in the body: the model id's last part. Pure. */
export const modelShortName = (model: string): string =>
    model.split('/').at(-1) ?? model
