import { Effect, Layer } from 'effect'

import { checkRecipient, notSent } from '../server/email-recipient.ts'
import { Mailer } from '../server/mailer.ts'

/** One send `fakeMailer` recorded (`html` is `undefined` when not given). */
export interface SentMail {
    readonly to: string
    readonly subject: string
    readonly text: string
    readonly html: string | undefined
}

/** What `fakeMailer` gives: the `Mailer` layer, the sends so far, and a switch to fail the next one. */
export interface FakeMailer {
    readonly layer: Layer.Layer<Mailer>
    readonly sent: () => readonly SentMail[]
    readonly failNext: () => void
}

/**
 * A `Mailer` for tests: records each send in order instead of sending.
 * `failNext()` fails exactly the next send with `EmailNotSent` (recording
 * nothing for it). `to` is checked as `Mailer` checks it.
 *
 * @example
 * ```ts
 * const mailer = fakeMailer()
 * // provide mailer.layer, run the mutation, then:
 * expect(mailer.sent()[0]?.text).toContain('Your code')
 * ```
 */
export function fakeMailer(): FakeMailer {
    const sends: SentMail[] = []
    let failing = false
    const layer = Layer.succeed(Mailer, {
        send: ({ to, subject, text, html }) =>
            Effect.gen(function* () {
                yield* checkRecipient(to)
                if (failing) {
                    failing = false
                    return yield* Effect.fail(notSent(to))
                }
                sends.push({ to, subject, text, html })
            }),
    })
    return {
        layer,
        sent: () => [...sends],
        failNext: () => {
            failing = true
        },
    }
}
