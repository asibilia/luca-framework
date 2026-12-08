import { Context, Effect, Layer } from 'effect'

import { Bindings } from './bindings.ts'
import { checkRecipient, notSent } from './email-recipient.ts'
import type { EmailNotSent } from './errors.ts'

import { senderAddress, senderName } from '../logic/email-address.ts'
import type {
    ResourcesDecl,
    SendEmailBinding,
    SendEmailMessage,
} from '../logic/resources.ts'

/** One email: one bare address in `to`, a plain `text` body and an optional `html` one. */
export interface MailMessage {
    readonly to: string
    readonly subject: string
    readonly text: string
    readonly html?: string
}

/** What `Mailer` does. */
export interface MailerShape {
    /**
     * Sends one email through the `send_email` binding, or, where the
     * binding is absent (every stage but `prod`, `vite dev`, `ui-kit
     * preview`), logs it and succeeds. Fails with `EmailNotSent` for a bad
     * `to` or a rejected send.
     */
    readonly send: (
        message: MailMessage
    ) => Effect.Effect<void, EmailNotSent, Bindings>
}

function rejectionText(cause: unknown): string {
    return cause instanceof Error ? cause.message : String(cause)
}

/**
 * Sends email from a sender declared in `resources.email`. Built once in
 * the app's `AppLayer`; `send` reads `Bindings` when it runs, so the mode
 * comes from the binding (bound on `prod` only), not from `IS_DEV`.
 *
 * @example
 * ```ts
 * export const AppLayer = Layer.mergeAll(
 *     NotesRepo.layer,
 *     Mailer.layer({ resources, binding: 'EMAIL' })
 * )
 * yield* (yield* Mailer).send({ to, subject: 'Sign in', text })
 * ```
 */
export class Mailer extends Context.Service<Mailer, MailerShape>()(
    '@alecsibilia/ui-kit/server/Mailer'
) {
    static layer({
        resources,
        binding,
    }: {
        readonly resources: ResourcesDecl
        readonly binding: string
    }): Layer.Layer<Mailer> {
        const senders = resources.email ?? {}
        const decl = Object.hasOwn(senders, binding)
            ? senders[binding]
            : undefined
        if (decl === undefined) {
            const names = Object.keys(senders).sort().join(', ')
            throw new Error(
                `Mailer.layer: "${binding}" is not a sender in resources.email (email has ${names || 'none'}).`
            )
        }
        const address = senderAddress(decl)
        const name = senderName(decl)
        const from = name === undefined ? address : { name, email: address }
        return Layer.succeed(Mailer, {
            send: ({ to, subject, text, html }) =>
                Effect.gen(function* () {
                    yield* checkRecipient(to)
                    const env = yield* Bindings
                    const sender = Reflect.get(env, binding) as
                        | SendEmailBinding
                        | undefined
                    if (sender === undefined) {
                        yield* Effect.logInfo(
                            [
                                `[ui-kit mail] ${binding} is not bound here (only prod sends), so this email was logged, not sent.`,
                                `to: ${to}`,
                                `subject: ${subject}`,
                                '',
                                text,
                            ].join('\n')
                        )
                        return
                    }
                    const message: SendEmailMessage = {
                        from,
                        to,
                        subject,
                        text,
                        ...(html === undefined ? {} : { html }),
                    }
                    yield* Effect.tryPromise({
                        try: () => sender.send(message),
                        catch: rejectionText,
                    }).pipe(
                        Effect.catch((reason) =>
                            Effect.logError(
                                `[ui-kit mail] email to "${to}" was not sent: ${reason}`
                            ).pipe(Effect.andThen(Effect.fail(notSent(to))))
                        )
                    )
                }),
        })
    }
}
