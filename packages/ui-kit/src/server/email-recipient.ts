import { Effect } from 'effect'

import { EmailNotSent } from './errors.ts'

import { isEmailAddress } from '../logic/email-address.ts'

/** Fails with `EmailNotSent` unless `to` is one bare address (`Mailer` and `fakeMailer`). */
export const checkRecipient = (to: string): Effect.Effect<void, EmailNotSent> =>
    isEmailAddress(to)
        ? Effect.void
        : Effect.fail(
              new EmailNotSent({
                  message: `to "${to}" is not one email address.`,
              })
          )

/** The `EmailNotSent` for a send to `to` that did not go out. */
export const notSent = (to: string): EmailNotSent =>
    new EmailNotSent({ message: `email to "${to}" was not sent.` })
