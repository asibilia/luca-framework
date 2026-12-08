import { describe, expect, it } from 'bun:test'
import { Effect, Layer, Logger } from 'effect'

import { Bindings } from './bindings.ts'
import { Mailer } from './mailer.ts'

import {
    defineResources,
    type ResourcesDecl,
    type SendEmailMessage,
} from '../logic/resources.ts'
import { fakeMailer } from '../test/index.ts'

/*
 * `Mailer`: sends through the `send_email` binding when `Bindings` has it
 * (prod), logs each email instead where it is absent, and fails with
 * `EmailNotSent`; `fakeMailer` records sends for app tests.
 */

const base = {
    name: 'mail-app',
    compatibility: { date: '2026-11-01', flags: ['nodejs_compat'] },
} as const

const bare = defineResources({
    ...base,
    email: { EMAIL: { from: 'hello@example.com' } },
})

const named = defineResources({
    ...base,
    email: { EMAIL: { from: 'HeartGold <hello@example.com>' } },
})

interface LogEntry {
    readonly level: string
    readonly text: string
}

const textOf = (message: unknown): string =>
    Array.isArray(message) ? message.map(String).join(' ') : String(message)

/** A `send_email` binding that records each message, or rejects with `reject`. */
function fakeSendEmail(reject?: Error) {
    const calls: SendEmailMessage[] = []
    return {
        calls,
        send: async (message: SendEmailMessage) => {
            calls.push(message)
            if (reject) throw reject
            return { messageId: `m-${calls.length}` }
        },
    }
}

const sendWith = (message: {
    readonly to: string
    readonly subject: string
    readonly text: string
    readonly html?: string
}) =>
    Effect.gen(function* () {
        const mailer = yield* Mailer
        return yield* mailer.send(message)
    })

/** Runs one send with `layer` and `env` as `Bindings`; returns its failure (or undefined) and the logs. */
async function run({
    layer,
    env,
    message,
}: {
    readonly layer: Layer.Layer<Mailer>
    readonly env: Readonly<Record<string, unknown>>
    readonly message: Parameters<typeof sendWith>[0]
}) {
    const logs: LogEntry[] = []
    const capture = Logger.make((options) => {
        logs.push({ level: options.logLevel, text: textOf(options.message) })
    })
    const error = await Effect.runPromise(
        sendWith(message).pipe(
            Effect.flip,
            Effect.map((failure): unknown => failure),
            Effect.catch(() => Effect.succeed(undefined)),
            Effect.provide(
                Layer.mergeAll(
                    layer,
                    Bindings.layer(env),
                    Logger.layer([capture])
                )
            )
        )
    )
    return { error, logs }
}

const message = {
    to: 'a@example.com',
    subject: 'Hi',
    text: 'Code 123456',
}

describe('Mailer with the binding (prod)', () => {
    it('sends from, to, subject, text and html to the binding once', async () => {
        const EMAIL = fakeSendEmail()
        const { error } = await run({
            layer: Mailer.layer({ resources: bare, binding: 'EMAIL' }),
            env: { EMAIL },
            message: { ...message, html: '<p>Code</p>' },
        })
        expect(error).toBeUndefined()
        expect(EMAIL.calls).toEqual([
            {
                from: 'hello@example.com',
                to: 'a@example.com',
                subject: 'Hi',
                text: 'Code 123456',
                html: '<p>Code</p>',
            },
        ])
    })

    it('a display-name from is sent as name and email, and no html key without html', async () => {
        const EMAIL = fakeSendEmail()
        await run({
            layer: Mailer.layer({ resources: named, binding: 'EMAIL' }),
            env: { EMAIL },
            message,
        })
        expect(EMAIL.calls).toHaveLength(1)
        const sent = EMAIL.calls[0]
        expect(sent?.from).toEqual({
            name: 'HeartGold',
            email: 'hello@example.com',
        })
        expect(Object.keys(sent ?? {})).not.toContain('html')
    })

    it('a rejected send fails with EmailNotSent and logs the rejection at error level', async () => {
        const EMAIL = fakeSendEmail(new Error('quota'))
        const { error, logs } = await run({
            layer: Mailer.layer({ resources: bare, binding: 'EMAIL' }),
            env: { EMAIL },
            message,
        })
        expect(error).toMatchObject({
            _tag: 'EmailNotSent',
            message: 'email to "a@example.com" was not sent.',
        })
        const errors = logs.filter((entry) => entry.level === 'Error')
        expect(errors.map((entry) => entry.text).join('\n')).toContain('quota')
    })
})

describe('Mailer without the binding (previews, vite dev, ui-kit preview)', () => {
    it('logs one info block ending with the whole text, and sends nothing', async () => {
        const EMAIL = fakeSendEmail()
        const text = 'Your code is 123456.\n\nOr open https://app.example/s/t'
        const { error, logs } = await run({
            layer: Mailer.layer({ resources: bare, binding: 'EMAIL' }),
            env: {},
            message: { ...message, text },
        })
        expect(error).toBeUndefined()
        expect(EMAIL.calls).toEqual([])
        const block = [
            '[ui-kit mail] EMAIL is not bound here (only prod sends), so this email was logged, not sent.',
            'to: a@example.com',
            'subject: Hi',
            '',
            text,
        ].join('\n')
        expect(logs.filter((entry) => entry.level === 'Info')).toEqual([
            { level: 'Info', text: block },
        ])
    })
})

describe('Mailer recipients', () => {
    it('a to that is not one bare address fails with EmailNotSent and never calls the binding', async () => {
        const EMAIL = fakeSendEmail()
        const layer = Mailer.layer({ resources: bare, binding: 'EMAIL' })
        for (const to of ['a@x.com, b@x.com', 'nope', '', 'Ann <a@x.com>']) {
            const { error } = await run({
                layer,
                env: { EMAIL },
                message: { ...message, to },
            })
            expect(error).toMatchObject({
                _tag: 'EmailNotSent',
                message: `to "${to}" is not one email address.`,
            })
        }
        expect(EMAIL.calls).toEqual([])
    })
})

describe('Mailer.layer', () => {
    it('throws for a binding that is not a declared sender, naming the senders or none', () => {
        const mail = (resources: ResourcesDecl) => () =>
            Mailer.layer({ resources, binding: 'MAIL' })
        expect(mail(bare)).toThrow(
            'Mailer.layer: "MAIL" is not a sender in resources.email (email has EMAIL).'
        )
        expect(mail(base)).toThrow(
            'Mailer.layer: "MAIL" is not a sender in resources.email (email has none).'
        )
    })
})

describe('fakeMailer', () => {
    it('records sends in order; failNext fails exactly the next send and records nothing for it', async () => {
        const mailer = fakeMailer()
        const ok = (to: string, html?: string) =>
            run({
                layer: mailer.layer,
                env: {},
                message:
                    html === undefined
                        ? { ...message, to }
                        : { ...message, to, html },
            })
        expect((await ok('a@example.com', '<p>A</p>')).error).toBeUndefined()
        expect((await ok('b@example.com')).error).toBeUndefined()
        expect(mailer.sent()).toEqual([
            {
                to: 'a@example.com',
                subject: 'Hi',
                text: 'Code 123456',
                html: '<p>A</p>',
            },
            {
                to: 'b@example.com',
                subject: 'Hi',
                text: 'Code 123456',
                html: undefined,
            },
        ])
        mailer.failNext()
        expect((await ok('c@example.com')).error).toMatchObject({
            _tag: 'EmailNotSent',
            message: 'email to "c@example.com" was not sent.',
        })
        expect((await ok('d@example.com')).error).toBeUndefined()
        expect(mailer.sent().map((sent) => sent.to)).toEqual([
            'a@example.com',
            'b@example.com',
            'd@example.com',
        ])
    })
})
